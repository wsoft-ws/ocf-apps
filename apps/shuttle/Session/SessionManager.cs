using System.Net;
using shuttle.Mantle;
using shuttle.Pods;
using shuttle.Protocol;
using shuttle.Unity;

namespace shuttle.Session;

public enum SessionPhase
{
    Idle,       // セッションなし
    Preparing,  // session_prepare送信済み、Unityのsession_ready待ち
    Playing,    // ゲーム中(aim/shotを送る)
}

/// <summary>
/// ゲーム前→ゲーム中→ゲーム後の流れを管理する。
/// UnityからのTCPメッセージとWiiリモコンの入力を受け、mantle・Unityへ中継する。
/// </summary>
public sealed class SessionManager : IUnityMessageHandler
{
    static readonly TimeSpan ShotRumble = TimeSpan.FromMilliseconds(150);

    readonly MantleClient mantle;
    readonly UnityUdpSender udp;
    readonly WiimoteHub wiimotes;
    readonly ShuttleOptions options;

    readonly Lock gate = new();
    SessionPhase phase = SessionPhase.Idle;
    long sid;
    Dictionary<long, int> warheads = [];    // セッションのPod。podId -> 今装填している特殊弾頭のID
    Dictionary<long, long> seqs = [];       // podId -> 直前に使ったseq
    long shotId;

    public SessionManager(MantleClient mantle, UnityUdpSender udp, WiimoteHub wiimotes, ShuttleOptions options)
    {
        this.mantle = mantle;
        this.udp = udp;
        this.wiimotes = wiimotes;
        this.options = options;
        wiimotes.Aimed += OnAimed;
        wiimotes.Fired += OnFired;
    }

    /// <summary>今のステップ(デバッグ表示用)</summary>
    public (SessionPhase Phase, long Sid, IReadOnlyCollection<long> PodIds, IReadOnlyDictionary<long, int> Warheads) State
    {
        get { lock (gate) return (phase, sid, warheads.Keys.ToArray(), new Dictionary<long, int>(warheads)); }
    }

    /// <summary>セッションを破棄して待機状態に戻す(デバッグ用)。mantle・Unityには何も送らない</summary>
    public void Reset()
    {
        lock (gate)
        {
            phase = SessionPhase.Idle;
            udp.Target = null;
        }
        Log.Info("session reset (debug)");
    }

    public Task HandleAsync(UnityInbound message, IUnityConnection connection, CancellationToken ct) => message.Type switch
    {
        MessageType.SessionCreate => OnSessionCreateAsync(message, connection, ct),
        MessageType.SessionReady => OnSessionReady(message),
        MessageType.SessionEnd => OnSessionEndAsync(message, connection, ct),
        MessageType.Elementario => OnElementario(message),
        _ => Unknown(message),
    };

    // ゲーム前: Podに装填する特殊弾頭を調べ、mantleにセッション開始を通知してUnityに返す
    async Task OnSessionCreateAsync(UnityInbound message, IUnityConnection connection, CancellationToken ct)
    {
        // TODO: mantleへの問い合わせに失敗したときにUnityへ何を返すか(仕様未定)
        var reservation = await mantle.GetReservationAsync(message.Sid, ct);
        var pods = (reservation.Attendees ?? [])
            .Where(a => a.PodId is not null)
            .Take(3)
            .Select(a => new PreparedPod(a.PodId!.Value.ToString(), a.User?.Warhead ?? 0))  // TODO: ユーザー未登録のPodの弾頭ID
            .ToList();

        await mantle.UpdateReservationStateAsync(message.Sid, ReservationState.Playing, ct);

        lock (gate)
        {
            phase = SessionPhase.Preparing;
            sid = message.Sid;
            warheads = pods.ToDictionary(p => long.Parse(p.Id), p => p.WarheadId);
            seqs = [];
            shotId = 0;
            udp.Target = connection.RemoteAddress is { } address ? new IPEndPoint(address, options.UnityUdpPort) : null;
        }

        await connection.SendAsync(new SessionPrepare(message.Sid, pods), ct);
    }

    Task OnSessionReady(UnityInbound message)
    {
        lock (gate)
        {
            if (phase != SessionPhase.Preparing || sid != message.Sid)
            {
                Log.Error($"unexpected session_ready: sid={message.Sid} (current sid={sid}, phase={phase})");
                return Task.CompletedTask;
            }
            // TODO: success=falseのときの扱い(仕様未定)。今はゲーム中にしないだけ
            if (!message.Success) return Task.CompletedTask;
            phase = SessionPhase.Playing;
        }
        Log.Info($"session {message.Sid} playing");
        return Task.CompletedTask;
    }

    // ゲーム後: 結果をmantleに登録してUnityに返す
    async Task OnSessionEndAsync(UnityInbound message, IUnityConnection connection, CancellationToken ct)
    {
        // 前のセッションのsession_endが遅れて届くことがあるので、今のセッションのときだけ終了させる。
        // 送信先の変更もsession_createと同じロックの中で行い、新しいセッションの送信先を消さないようにする
        lock (gate)
        {
            if (sid == message.Sid && phase != SessionPhase.Idle)
            {
                phase = SessionPhase.Idle;
                udp.Target = null;
            }
        }

        var success = true;
        try
        {
            // TODO: スコア(message.Pods)のmantleへの登録
            await mantle.UpdateReservationStateAsync(message.Sid, ReservationState.Completed, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            Log.Error($"session {message.Sid}: mantleへの登録に失敗しました", ex);
            success = false;
        }

        await connection.SendAsync(new SessionEndAck(message.Sid, success), ct);
    }

    // ゲーム中の特殊弾頭の変更。以降のshotに載せる弾頭IDを差し替える。Unityへの返信はしない
    Task OnElementario(UnityInbound message)
    {
        if (message is not { PodId: { } podId, WarheadId: { } warheadId })
        {
            Log.Error($"elementario without podId or warheadId: sid={message.Sid}");
            return Task.CompletedTask;
        }

        int previous;
        lock (gate)
        {
            if (phase == SessionPhase.Idle || sid != message.Sid || !warheads.TryGetValue(podId, out previous))
            {
                Log.Error($"unexpected elementario: sid={message.Sid} pod={podId} (current sid={sid}, phase={phase})");
                return Task.CompletedTask;
            }
            warheads[podId] = warheadId;
        }
        Log.Info($"warhead changed: pod={podId} {previous} -> {warheadId}");
        return Task.CompletedTask;
    }

    static Task Unknown(UnityInbound message)
    {
        Log.Error($"unknown message type: {message.Type}");
        return Task.CompletedTask;
    }

    // ゲーム中: Wiiリモコンが動いたらaimを送る(WiimoteHubのスレッドから呼ばれる)
    void OnAimed(long podId, PodPointer pointer)
    {
        AimMessage message;
        lock (gate)
        {
            if (phase != SessionPhase.Playing || !warheads.ContainsKey(podId)) return;
            message = new AimMessage(sid, podId, NextSeq(podId), pointer.Valid, pointer.X, pointer.Y, pointer.Screen);
        }
        udp.Send(message);
    }

    // ゲーム中: 撃ったらshotを送り、振動とSEでフィードバックする(WiimoteHubのスレッドから呼ばれる)
    void OnFired(long podId, PodPointer pointer)
    {
        ShotMessage message;
        lock (gate)
        {
            if (phase != SessionPhase.Playing || !warheads.TryGetValue(podId, out var warheadId)) return;
            message = new ShotMessage(sid, podId, NextSeq(podId), ++shotId, warheadId, pointer.Valid, pointer.X, pointer.Y, pointer.Screen);
        }
        udp.Send(message);
        Log.Info($"shot pod={podId} shotId={message.ShotId} warhead={message.WarheadId}");

        wiimotes.Rumble(podId, ShotRumble);
        // TODO: SEの再生
    }

    // aim/shotで共通のPodごとの連番
    long NextSeq(long podId)
    {
        var seq = seqs.GetValueOrDefault(podId) + 1;
        seqs[podId] = seq;
        return seq;
    }
}
