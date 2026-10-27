using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using shuttle.Unity;

namespace shuttle.Tests.Fakes;

/// <summary>
/// Unityの代わり。ループバックでTCP接続を張り、shuttleからのTCP返信とUDP(aim/shot)を受け取る。
/// </summary>
sealed class FakeUnity : IDisposable
{
    static readonly TimeSpan Timeout = TimeSpan.FromSeconds(5);

    readonly TcpClient client;
    readonly TcpClient server;
    readonly StreamReader reader;
    readonly UdpClient udp = new(new IPEndPoint(IPAddress.Loopback, 0));

    FakeUnity(TcpClient client, TcpClient server)
    {
        this.client = client;
        this.server = server;
        reader = new StreamReader(client.GetStream(), Encoding.UTF8);
        Connection = new UnityConnection(server);
    }

    /// <summary>shuttle側から見たこのUnityとの接続</summary>
    public UnityConnection Connection { get; }

    /// <summary>aim/shotを受け取るUDPポート</summary>
    public int UdpPort => ((IPEndPoint)udp.Client.LocalEndPoint!).Port;

    public static async Task<FakeUnity> ConnectAsync()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        try
        {
            var client = new TcpClient();
            var accept = listener.AcceptTcpClientAsync();
            await client.ConnectAsync(IPAddress.Loopback, ((IPEndPoint)listener.LocalEndpoint).Port);
            return new FakeUnity(client, await accept);
        }
        finally
        {
            listener.Stop();
        }
    }

    /// <summary>shuttleからのTCPメッセージを1行読む</summary>
    public async Task<JsonElement> ReadTcpAsync()
    {
        using var cts = new CancellationTokenSource(Timeout);
        var line = await reader.ReadLineAsync(cts.Token) ?? throw new EndOfStreamException();
        return JsonDocument.Parse(line).RootElement.Clone();
    }

    /// <summary>shuttleからのUDPメッセージを1つ受け取る。行末の改行も確認する</summary>
    public async Task<JsonElement> ReceiveUdpAsync()
    {
        using var cts = new CancellationTokenSource(Timeout);
        var result = await udp.ReceiveAsync(cts.Token);
        var text = Encoding.UTF8.GetString(result.Buffer);
        Assert.EndsWith("\n", text);
        return JsonDocument.Parse(text).RootElement.Clone();
    }

    /// <summary>しばらく待ってもUDPメッセージが届かないことを確認する</summary>
    public async Task AssertNoUdpAsync()
    {
        using var cts = new CancellationTokenSource(TimeSpan.FromMilliseconds(200));
        try
        {
            var result = await udp.ReceiveAsync(cts.Token);
            Assert.Fail($"unexpected udp message: {Encoding.UTF8.GetString(result.Buffer)}");
        }
        catch (OperationCanceledException) { }
    }

    public void Dispose()
    {
        reader.Dispose();
        client.Dispose();
        server.Dispose();
        udp.Dispose();
    }
}
