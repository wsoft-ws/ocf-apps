using System.Net;
using System.Text.Json;
using shuttle.Mantle;
using shuttle.Pods;
using shuttle.Protocol;
using shuttle.Session;
using shuttle.Tests.Fakes;
using shuttle.Unity;

namespace shuttle.Tests;

public sealed class SessionManagerTests : IAsyncLifetime
{
    static readonly PodPointer Pointer = new(true, 0.42, 0.71, ScreenName.Center);

    readonly FakeMantle mantle = new();
    readonly FakePodInput pods = new();
    readonly UnityUdpSender udp = new(0);
    FakeUnity unity = null!;
    SessionManager session = null!;

    public async Task InitializeAsync()
    {
        unity = await FakeUnity.ConnectAsync();
        var options = new ShuttleOptions { UnityUdpPort = unity.UdpPort };
        session = new SessionManager(mantle.CreateClient(), udp, pods, options);
    }

    public Task DisposeAsync()
    {
        unity.Dispose();
        udp.Dispose();
        return Task.CompletedTask;
    }

    Task SendAsync(string json) =>
        session.HandleAsync(JsonSerializer.Deserialize<UnityInbound>(json, NdJson.Options)!, unity.Connection, CancellationToken.None);

    async Task StartPlayingAsync(long sid = 12)
    {
        await SendAsync($$"""{"type":"session_create","sid":{{sid}}}""");
        await unity.ReadTcpAsync();
        await SendAsync($$"""{"type":"session_ready","sid":{{sid}},"success":true}""");
    }

    [Fact]
    public async Task SessionCreate_LoadsWarheadsMarksPlayingAndRepliesPrepare()
    {
        await SendAsync("""{"type":"session_create","sid":12}""");

        var reply = await unity.ReadTcpAsync();
        Assert.Equal("session_prepare", reply.GetProperty("type").GetString());
        Assert.Equal(12, reply.GetProperty("sid").GetInt64());
        // PodのないAttendeeは除外し、ユーザー未登録のPodは弾頭0
        Assert.Equal("""[{"id":"14","warheadId":2},{"id":"15","warheadId":0}]""", reply.GetProperty("pods").GetRawText());

        Assert.Collection(mantle.Requests,
            r => Assert.Equal((HttpMethod.Get, "/api/reservations/12"), (r.Method, r.Path)),
            r => Assert.Equal((HttpMethod.Patch, "/api/reservations/12", """{"state":"playing"}"""), (r.Method, r.Path, r.Body)));
    }

    [Fact]
    public async Task SessionCreate_WhenMantleFails_Throws()
    {
        mantle.Respond = _ => FakeMantle.Json(HttpStatusCode.InternalServerError, """{"error":"boom"}""");

        await Assert.ThrowsAsync<MantleException>(() => SendAsync("""{"type":"session_create","sid":12}"""));
    }

    [Fact]
    public async Task Aim_IsNotSentUntilSessionReady()
    {
        await SendAsync("""{"type":"session_create","sid":12}""");
        await unity.ReadTcpAsync();

        pods.Aim(14, Pointer);
        await unity.AssertNoUdpAsync();

        await SendAsync("""{"type":"session_ready","sid":12,"success":true}""");
        pods.Aim(14, Pointer);

        var aim = await unity.ReceiveUdpAsync();
        Assert.Equal("""{"type":"aim","sid":12,"podId":14,"seq":1,"valid":true,"x":0.42,"y":0.71,"screen":"center"}""", aim.GetRawText());
    }

    [Fact]
    public async Task SessionReady_WithFailure_DoesNotStartGame()
    {
        await SendAsync("""{"type":"session_create","sid":12}""");
        await unity.ReadTcpAsync();
        await SendAsync("""{"type":"session_ready","sid":12,"success":false}""");

        pods.Aim(14, Pointer);

        await unity.AssertNoUdpAsync();
    }

    [Fact]
    public async Task Shot_SharesSeqWithAimPerPodAndRumbles()
    {
        await StartPlayingAsync();

        pods.Aim(14, Pointer);
        pods.Fire(14, Pointer);
        pods.Fire(15, Pointer);
        pods.Fire(14, Pointer with { Valid = false });

        var aim = await unity.ReceiveUdpAsync();
        var shot1 = await unity.ReceiveUdpAsync();
        var shot2 = await unity.ReceiveUdpAsync();
        var shot3 = await unity.ReceiveUdpAsync();

        Assert.Equal((14, 1), (aim.GetProperty("podId").GetInt64(), aim.GetProperty("seq").GetInt64()));
        Assert.Equal("""{"type":"shot","sid":12,"podId":14,"seq":2,"shotId":1,"valid":true,"x":0.42,"y":0.71,"screen":"center"}""", shot1.GetRawText());
        // seqはPodごと、shotIdはセッション全体で連番
        Assert.Equal((15, 1, 2), (shot2.GetProperty("podId").GetInt64(), shot2.GetProperty("seq").GetInt64(), shot2.GetProperty("shotId").GetInt64()));
        Assert.Equal((14, 3, 3), (shot3.GetProperty("podId").GetInt64(), shot3.GetProperty("seq").GetInt64(), shot3.GetProperty("shotId").GetInt64()));
        Assert.False(shot3.GetProperty("valid").GetBoolean());

        Assert.Equal([14L, 15L, 14L], pods.Rumbles.Select(r => r.PodId));
    }

    [Fact]
    public async Task InputFromPodOutsideSession_IsIgnored()
    {
        await StartPlayingAsync();

        pods.Aim(99, Pointer);
        pods.Fire(99, Pointer);

        await unity.AssertNoUdpAsync();
        Assert.Empty(pods.Rumbles);
    }

    [Fact]
    public async Task SessionEnd_MarksCompletedAcksAndStopsGame()
    {
        await StartPlayingAsync();

        await SendAsync("""{"type":"session_end","sid":12,"reason":"completed","pods":[]}""");

        var ack = await unity.ReadTcpAsync();
        Assert.Equal("""{"type":"session_end_ack","sid":12,"success":true}""", ack.GetRawText());
        var last = mantle.Requests[^1];
        Assert.Equal((HttpMethod.Patch, "/api/reservations/12", """{"state":"completed"}"""), (last.Method, last.Path, last.Body));

        pods.Aim(14, Pointer);
        await unity.AssertNoUdpAsync();
    }

    [Fact]
    public async Task SessionEnd_WhenMantleFails_AcksWithFailure()
    {
        await StartPlayingAsync();
        mantle.Respond = _ => FakeMantle.Json(HttpStatusCode.InternalServerError, """{"error":"boom"}""");

        await SendAsync("""{"type":"session_end","sid":12,"reason":"completed","pods":[]}""");

        var ack = await unity.ReadTcpAsync();
        Assert.False(ack.GetProperty("success").GetBoolean());
    }

    [Fact]
    public async Task StaleSessionEnd_DoesNotStopCurrentSession()
    {
        await StartPlayingAsync(sid: 12);

        // 前のセッション(11)のsession_endが遅れて届いても、今のセッションの送信は続く
        await SendAsync("""{"type":"session_end","sid":11,"reason":"completed","pods":[]}""");
        var ack = await unity.ReadTcpAsync();
        Assert.Equal(11, ack.GetProperty("sid").GetInt64());

        pods.Aim(14, Pointer);
        var aim = await unity.ReceiveUdpAsync();
        Assert.Equal(12, aim.GetProperty("sid").GetInt64());
    }

    [Fact]
    public async Task NewSession_ResetsSeqAndShotId()
    {
        await StartPlayingAsync(sid: 12);
        pods.Fire(14, Pointer);
        await unity.ReceiveUdpAsync();
        await SendAsync("""{"type":"session_end","sid":12,"reason":"completed","pods":[]}""");
        await unity.ReadTcpAsync();

        await StartPlayingAsync(sid: 12);
        pods.Fire(14, Pointer);

        var shot = await unity.ReceiveUdpAsync();
        Assert.Equal((1, 1), (shot.GetProperty("seq").GetInt64(), shot.GetProperty("shotId").GetInt64()));
    }
}
