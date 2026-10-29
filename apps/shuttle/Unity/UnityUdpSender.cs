using System.Net;
using System.Net.Sockets;
using shuttle.Protocol;

namespace shuttle.Unity;

/// <summary>
/// aim/shotをUnityへUDPで送る。送信元ポートはOSに自動割当させる(Unity側と固定ポートが競合しないようにするため)。
/// 送信先ポートはUnityがsession_readyで通知してきたポートを使う(Targetを参照)。
/// </summary>
public sealed class UnityUdpSender() : IDisposable
{
    readonly UdpClient udp = new(0);

    /// <summary>送信先。セッションを始めたときに、session_prepareを送るUnityに設定する。nullなら送らない</summary>
    public IPEndPoint? Target { get; set; }

    /// <summary>
    /// aim/shotを送ろうとしたとき、送信先の有無にかかわらず呼ばれる(エミュレーターでの表示用)。
    /// WiimoteHubのスレッドから呼ばれる
    /// </summary>
    public event Action<object>? Sending;

    public void Send<T>(T message) where T : notnull
    {
        Sending?.Invoke(message);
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
