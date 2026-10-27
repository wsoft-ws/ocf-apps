using System.Net;
using System.Net.Sockets;
using shuttle.Protocol;

namespace shuttle.Unity;

/// <summary>
/// aim/shotをUnityへUDPで送る。仕様通り自分側もUDP/5001を使う。
/// </summary>
public sealed class UnityUdpSender(int localPort) : IDisposable
{
    readonly UdpClient udp = new(localPort);

    /// <summary>送信先。session_createを受けたときに接続元のUnityに設定する。nullなら送らない</summary>
    public IPEndPoint? Target { get; set; }

    public void Send<T>(T message)
    {
        if (Target is not { } target) return;
        var line = NdJson.Serialize(message);
        try
        {
            udp.Send(line, line.Length, target);
        }
        catch (SocketException ex)
        {
            Log.Error($"udp send to {target} failed", ex);
        }
    }

    public void Dispose() => udp.Dispose();
}
