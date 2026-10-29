using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using shuttle.Protocol;

namespace shuttle.Unity;

public interface IUnityMessageHandler
{
    Task HandleAsync(UnityInbound message, IUnityConnection connection, CancellationToken ct);
}

/// <summary>
/// メッセージを送ってきたUnity。実機はTCPのUnityConnection、デバッグ時はエミュレーター。
/// </summary>
public interface IUnityConnection
{
    /// <summary>aim/shotをUDPで送る先のIP。nullならネットワークには送らない(エミュレーター)</summary>
    IPAddress? RemoteAddress { get; }

    Task SendAsync<T>(T message, CancellationToken ct);
}

/// <summary>
/// UnityからのTCP接続を待ち受け、受信したND-JSONをhandlerに渡す。
/// </summary>
public sealed class UnityTcpServer(int port, IUnityMessageHandler handler)
{
    readonly Lock gate = new();
    UnityConnection? current;

    /// <summary>最後に接続してきたUnity。セッションを始めるときにsession_prepareを送る先。つながっていなければnull</summary>
    public IUnityConnection? Current
    {
        get { lock (gate) return current; }
    }

    public async Task RunAsync(CancellationToken ct)
    {
        var listener = new TcpListener(IPAddress.Any, port);
        listener.Start();
        Log.Info($"TCP listening on :{port}");
        try
        {
            while (true)
            {
                var client = await listener.AcceptTcpClientAsync(ct);
                _ = HandleClientAsync(client, ct);
            }
        }
        catch (OperationCanceledException) { }
        finally
        {
            listener.Stop();
        }
    }

    async Task HandleClientAsync(TcpClient client, CancellationToken ct)
    {
        using var _ = client;
        var connection = new UnityConnection(client);
        lock (gate) current = connection;
        Log.Info($"Unity connected: {client.Client.RemoteEndPoint}");
        try
        {
            using var reader = new StreamReader(client.GetStream(), Encoding.UTF8);
            while (await reader.ReadLineAsync(ct) is { } line)
            {
                if (string.IsNullOrWhiteSpace(line)) continue;
                Log.Info($"tcp-recv {line}");

                UnityInbound? message;
                try
                {
                    message = JsonSerializer.Deserialize<UnityInbound>(line, NdJson.Options);
                }
                catch (JsonException ex)
                {
                    Log.Error("invalid json", ex);
                    continue;
                }
                if (message is null) continue;

                try
                {
                    await handler.HandleAsync(message, connection, ct);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    Log.Error($"{message.Type}の処理に失敗しました", ex);
                }
            }
        }
        catch (OperationCanceledException) { }
        catch (IOException ex)
        {
            Log.Error("TCP connection error", ex);
        }
        // 後から別のUnityがつながっていれば、そちらを残す
        lock (gate)
        {
            if (current == connection) current = null;
        }
        Log.Info($"Unity disconnected: {connection.RemoteAddress}");
    }
}

/// <summary>
/// 接続中のUnity。返信の書き込みを直列化する。
/// </summary>
public sealed class UnityConnection(TcpClient client) : IUnityConnection
{
    readonly SemaphoreSlim writeLock = new(1, 1);

    public IPAddress? RemoteAddress { get; } = ((IPEndPoint)client.Client.RemoteEndPoint!).Address;

    public async Task SendAsync<T>(T message, CancellationToken ct)
    {
        var line = NdJson.Serialize(message);
        await writeLock.WaitAsync(ct);
        try
        {
            await client.GetStream().WriteAsync(line, ct);
        }
        finally
        {
            writeLock.Release();
        }
        Log.Info($"tcp-send {Encoding.UTF8.GetString(line).TrimEnd()}");
    }
}
