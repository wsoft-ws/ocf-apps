using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using shuttle;
using shuttle.Mantle;
using shuttle.Pods;
using shuttle.Protocol;
using shuttle.Session;
using shuttle.Unity;

const string members = """{"id":4,"status":"accepted","members":[{"id":4,"reserv_id":4,"pod_id":1,"user":{"id":10,"name":"fixture","warhead":2}},{"id":5,"reserv_id":4,"pod_id":2,"user":{"id":11,"name":"fixture2","warhead":3}},{"id":7,"reserv_id":4,"pod_id":3}]}""";
await VerifyPreparation("No members", """{"id":4,"status":"accepted","members":[]}""", 0);
await VerifyPreparation("Members without pod assignments", """{"id":4,"status":"accepted","members":[{"id":4,"reserv_id":4}]}""", 0);
await VerifyPreparation("Members and guest warheads", members, 3);
await VerifyUdpRouting(members);

if (args.Length == 2 && args[0] == "--verify-url")
{
    using var http = new HttpClient();
    var live = await new MantleClient(http, new Uri(args[1])).GetReservationAsync(4);
    Console.WriteLine($"READ-ONLY LIVE CHECK: reservation={live.Id}, status={live.Status}, assigned pods=[{string.Join(",", live.Members.Where(a => a.PodId is not null).Select(a => a.PodId))}]");
}

static async Task VerifyPreparation(string name, string json, int count)
{
    using var http = new HttpClient(new Fixture(json));
    using var udp = new UnityUdpSender();
    var hub = new WiimoteHub();
    var manager = new SessionManager(new MantleClient(http, new Uri("http://fixture/")), udp, hub, new ShuttleOptions());
    var target = new Target();
    var started = await manager.StartAsync(4, target);
    if (count == 0)
    {
        Check(!started && target.Prepare is null && manager.State.Phase == SessionPhase.Idle, name);
        return;
    }
    Check(started && target.Prepare?.Pods.Count == count &&
        target.Prepare.Pods.Select(p => p.Id).SequenceEqual([1L, 2L, 3L]) &&
        target.Prepare.Pods.Select(p => p.WarheadId).SequenceEqual([2, 3, 0]), name);
    using var wire = JsonDocument.Parse(target.Payload);
    Check(wire.RootElement.GetProperty("pods")[0].GetProperty("id").ValueKind == JsonValueKind.Number,
        "Prepared pod IDs are numbers on the wire");
}

static async Task VerifyUdpRouting(string json)
{
    using var receiver = new UdpClient(new IPEndPoint(IPAddress.Loopback, 0));
    var expectedPort = ((IPEndPoint)receiver.Client.LocalEndPoint).Port;
    using var http = new HttpClient(new Fixture(json));
    using var udp = new UnityUdpSender();
    var hub = new WiimoteHub();
    var manager = new SessionManager(new MantleClient(http, new Uri("http://fixture/")), udp, hub, new ShuttleOptions());
    var target = new Target(IPAddress.Loopback);
    await manager.StartAsync(4, target);
    Check(udp.Target is null, "No controller packets are routed before session_ready");
    var readyJson = JsonSerializer.Serialize(new { type = "session_ready", sid = 4, success = true, udpPort = expectedPort });
    await manager.HandleAsync(JsonSerializer.Deserialize<UnityInbound>(readyJson, NdJson.Options), target, default);
    Check(udp.Target?.Port == expectedPort && manager.State.Phase == SessionPhase.Playing, "Unity's announced UDP port is selected");
    Check(hub.Signaled.Order().SequenceEqual([1L, 2L, 3L]), "session_ready blinks and rumbles the session's controllers");
    foreach (var type in new[] { "aim", "shot" })
    {
        hub.Emit(type, 1, new PodPointer(true, 0.25, 0.75, "center"));
        var packet = await receiver.ReceiveAsync().WaitAsync(TimeSpan.FromSeconds(2));
        using var document = JsonDocument.Parse(packet.Buffer);
        var root = document.RootElement;
        Check(root.GetProperty("type").GetString() == type && root.GetProperty("podId").GetInt32() == 1 &&
            root.GetProperty("x").GetDouble() == 0.25 && root.GetProperty("y").GetDouble() == 0.75,
            $"{type} reaches Unity's announced UDP port");
    }
    await manager.StartAsync(4, target);
    await manager.HandleAsync(new UnityInbound(MessageType.SessionReady, 4, true, null, null), target, default);
    Check(udp.Target is null, "Missing UDP port does not route packets to a guessed destination");
    await manager.StartAsync(4, target);
    hub.Signaled.Clear();
    await manager.HandleAsync(new UnityInbound(MessageType.SessionReady, 4, false, null, null, UdpPort: expectedPort), target, default);
    Check(udp.Target is null && manager.State.Phase == SessionPhase.Idle, "Failed preparation returns to idle without routing input");
    Check(hub.Signaled.Count == 0, "Failed preparation does not signal controllers");
}

static void Check(bool condition, string message)
{
    if (!condition) throw new Exception(message);
    Console.WriteLine($"PASS: {message}");
}

sealed class Fixture(string json) : HttpMessageHandler
{
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") });
}

sealed class Target(IPAddress address = null) : IUnityConnection
{
    public IPAddress RemoteAddress => address;
    public SessionPrepare Prepare;
    public byte[] Payload;
    public Task SendAsync<T>(T message, CancellationToken ct)
    {
        Prepare = (SessionPrepare)(object)message;
        Payload = NdJson.Serialize(message);
        return Task.CompletedTask;
    }
}