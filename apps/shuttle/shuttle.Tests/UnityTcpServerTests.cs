using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading.Channels;
using shuttle.Protocol;
using shuttle.Unity;

namespace shuttle.Tests;

public class UnityTcpServerTests
{
    static readonly TimeSpan Timeout = TimeSpan.FromSeconds(5);

    /// <summary>受け取ったメッセージを記録し、session_createにだけ返信する。typeが"throw"なら例外を投げる</summary>
    sealed class RecordingHandler : IUnityMessageHandler
    {
        public Channel<UnityInbound> Received { get; } = Channel.CreateUnbounded<UnityInbound>();

        public async Task HandleAsync(UnityInbound message, UnityConnection connection, CancellationToken ct)
        {
            await Received.Writer.WriteAsync(message, ct);
            if (message.Type == "throw") throw new InvalidOperationException("boom");
            if (message.Type == MessageType.SessionCreate)
                await connection.SendAsync(new SessionPrepare(message.Sid, []), ct);
        }
    }

    static int FreePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }

    static async Task<TcpClient> ConnectAsync(int port)
    {
        // サーバーの起動を待つため、接続できるまで少しリトライする
        for (var i = 0; ; i++)
        {
            try
            {
                var client = new TcpClient();
                await client.ConnectAsync(IPAddress.Loopback, port);
                return client;
            }
            catch (SocketException) when (i < 50)
            {
                await Task.Delay(100);
            }
        }
    }

    [Fact]
    public async Task ReceivesNdJsonAndReplies()
    {
        var handler = new RecordingHandler();
        var port = FreePort();
        using var cts = new CancellationTokenSource();
        var server = new UnityTcpServer(port, handler).RunAsync(cts.Token);

        using var client = await ConnectAsync(port);
        var stream = client.GetStream();
        using var reader = new StreamReader(stream, Encoding.UTF8);

        // 空行・壊れたJSON・ハンドラの例外があっても接続は維持され、後続のメッセージを処理する
        var lines = "\n{not json\n" + """{"type":"throw","sid":1}""" + "\n" + """{"type":"session_create","sid":12}""" + "\n";
        await stream.WriteAsync(Encoding.UTF8.GetBytes(lines));

        using var timeout = new CancellationTokenSource(Timeout);
        Assert.Equal("throw", (await handler.Received.Reader.ReadAsync(timeout.Token)).Type);
        var create = await handler.Received.Reader.ReadAsync(timeout.Token);
        Assert.Equal((MessageType.SessionCreate, 12L), (create.Type, create.Sid));

        var reply = await reader.ReadLineAsync(timeout.Token);
        Assert.Equal("""{"type":"session_prepare","sid":12,"pods":[]}""", reply);

        cts.Cancel();
        await server.WaitAsync(Timeout);
    }
}
