using System.Net;
using System.Text;
using shuttle.Protocol;
using shuttle.Unity;

namespace shuttle.Emulation;

/// <summary>
/// Unityのエミュレーター。本物のUnityの代わりにsession_create/session_ready/session_endをSessionManagerへ送り、
/// shuttleからの返信(TCP)とaim/shot(UDP)を受け取る。
/// aim/shotはネットワークには送らず、送ろうとしたものを横取りして表示する。
/// </summary>
public sealed class UnityEmulator : IUnityConnection
{
    readonly IUnityMessageHandler session;
    readonly Lock gate = new();
    readonly Dictionary<long, int> shotsFired = [];   // podId -> session_create以降に受け取ったshotの数

    public UnityEmulator(IUnityMessageHandler session, UnityUdpSender udp)
    {
        this.session = session;
        udp.Sending += OnUdpSending;
    }

    // エミュレーターのaim/shotはネットワークに送らない
    public IPAddress? RemoteAddress => null;

    /// <summary>Unityとやりとりしたメッセージ(方向と1行のJSON)。aimは数が多いのでここには流さない。任意のスレッドから呼ばれる</summary>
    public event Action<string, string>? Message;

    /// <summary>aimを受け取った(podIdとメッセージ)。WiimoteHubのスレッドから呼ばれる</summary>
    public event Action<long, AimMessage>? Aimed;

    public Task CreateAsync(long sid)
    {
        lock (gate) shotsFired.Clear();
        return SendToShuttleAsync(
            new UnityInbound(MessageType.SessionCreate, sid, false, null, null),
            new { type = MessageType.SessionCreate, sid });
    }

    public Task ReadyAsync(long sid, bool success) => SendToShuttleAsync(
        new UnityInbound(MessageType.SessionReady, sid, success, null, null),
        new { type = MessageType.SessionReady, sid, success });

    /// <summary>ゲーム中の特殊弾頭の変更を送る(shuttleからの返信はない)</summary>
    public Task ElementarioAsync(long sid, long podId, int warheadId) => SendToShuttleAsync(
        new UnityInbound(MessageType.Elementario, sid, false, null, null, podId, warheadId),
        new { type = MessageType.Elementario, sid, podId, warheadId });

    /// <summary>session_endを送る。結果は受け取ったshotの数だけ入れる(当たり判定はUnityの仕事なので0)</summary>
    public Task EndAsync(long sid, string reason, IEnumerable<long> podIds)
    {
        List<PodResult> results;
        lock (gate) results = podIds.Select(id => new PodResult(id, 0, shotsFired.GetValueOrDefault(id), 0, [])).ToList();
        return SendToShuttleAsync(
            new UnityInbound(MessageType.SessionEnd, sid, false, reason, results),
            new { type = MessageType.SessionEnd, sid, reason, pods = results });
    }

    /// <param name="wire">表示用の、本物のUnityが送るのと同じ形のメッセージ</param>
    async Task SendToShuttleAsync(UnityInbound message, object wire)
    {
        Message?.Invoke("unity→shuttle", Encoding.UTF8.GetString(NdJson.Serialize(wire)).TrimEnd());
        try
        {
            await session.HandleAsync(message, this, CancellationToken.None);
        }
        catch (Exception ex)
        {
            // 本物のUnityTcpServerと同じく、処理の失敗はログに出してUnityには何も返さない
            Message?.Invoke("error", $"{message.Type}の処理に失敗しました: {ex.Message}");
            Log.Error($"{message.Type}の処理に失敗しました(エミュレーター)", ex);
        }
    }

    // shuttleからのTCPの返信
    public Task SendAsync<T>(T message, CancellationToken ct)
    {
        Message?.Invoke("shuttle→unity", Encoding.UTF8.GetString(NdJson.Serialize(message)).TrimEnd());
        return Task.CompletedTask;
    }

    void OnUdpSending(object message)
    {
        switch (message)
        {
            case AimMessage aim:
                Aimed?.Invoke(aim.PodId, aim);
                break;
            case ShotMessage shot:
                lock (gate) shotsFired[shot.PodId] = shotsFired.GetValueOrDefault(shot.PodId) + 1;
                Message?.Invoke("shuttle→unity (udp)", Encoding.UTF8.GetString(NdJson.Serialize(shot)).TrimEnd());
                break;
        }
    }
}
