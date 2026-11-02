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
/// shuttleの画面から始め(StartAsync)、UnityからのTCPメッセージとWiiリモコンの入力を受けてmantle・Unityへ中継する。
/// </summary>
public sealed class SessionManager : IUnityMessageHandler
{
    // 1発ごとの振動。連射の間隔より短くして、連射中も1発ずつの手応えが分かるようにする
    static readonly TimeSpan ShotRumble = TimeSpan.FromMilliseconds(200);

    // session_readyを受けたら、使うPodのWiiリモコンのLEDをすべて点滅させて振動させ、ゲームが始まったことを知らせる
    static readonly TimeSpan ReadyBlink = TimeSpan.FromSeconds(1);
    static readonly TimeSpan ReadyRumble = TimeSpan.FromSeconds(1);

    // 連射の間隔。トリガーを引きっぱなしにすると、この間隔でshotを送り続ける。
    // 特殊弾頭ごとに変える場合はFireIntervalByWarheadに書く(ないものはFireInterval)
    static readonly TimeSpan FireInterval = TimeSpan.FromMilliseconds(1000);
    static readonly Dictionary<int, TimeSpan> FireIntervalByWarhead = new()
    {
        [2] = TimeSpan.FromMilliseconds(500),
    };

    // ユーザー未登録(ニックネームのみ)のゲストは弾頭の好みを保存する先がないため、標準弾頭で固定する
    const int DefaultWarheadForGuest = 0;

    readonly MantleClient mantle;
    readonly UnityUdpSender udp;
    readonly WiimoteHub wiimotes;
    readonly ShuttleOptions options;

    readonly Lock gate = new();
    SessionPhase phase = SessionPhase.Idle;
    long sid;
    Dictionary<long, long> attendeeIds = [];    // セッションのPod。podId -> mantleのattendee ID(結果登録に使う)
    Dictionary<long, int> warheads = [];    // セッションのPod。podId -> 今装填している特殊弾頭のID
    Dictionary<long, long> seqs = [];       // podId -> 直前に使ったseq
    Dictionary<long, TimeSpan> lastShotAt = [];     // podId -> 最後に撃った時刻(Stopwatchの経過時間)
    readonly System.Diagnostics.Stopwatch clock = System.Diagnostics.Stopwatch.StartNew();
    long shotId;

    public SessionManager(MantleClient mantle, UnityUdpSender udp, WiimoteHub wiimotes, ShuttleOptions options)
    {
        this.mantle = mantle;
        this.udp = udp;
        this.wiimotes = wiimotes;
        this.options = options;
        wiimotes.Aimed += OnAimed;
        wiimotes.Fired += OnFired;
        wiimotes.TriggerHeld += OnTriggerHeld;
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
        MessageType.SessionReady => OnSessionReadyAsync(message, connection, ct),
        MessageType.SessionEnd => OnSessionEndAsync(message, connection, ct),
        MessageType.Elementario => OnElementario(message),
        _ => Unknown(message),
    };

    /// <summary>
    /// ゲーム前: shuttleの画面でsidを指定して始める。Podに装填する特殊弾頭をmantleから調べ、Unityにsession_prepareを送る。
    /// mantleの予約はUnityからsession_readyが返ってきたときにplayingにする。
    /// </summary>
    /// <returns>session_prepareを送れたらtrue。mantleへの問い合わせに失敗したらUnityには何も送らずfalse</returns>
    public async Task<bool> StartAsync(long sessionId, IUnityConnection connection, CancellationToken ct = default)
    {
        List<Attendee> attendees;
        try
        {
            var reservation = await mantle.GetReservationAsync(sessionId, ct);
            attendees = (reservation.Members ?? [])
                .Where(a => a.PodId is not null)
                .Take(3)
                .ToList();
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            Log.Error($"session {sessionId}: mantleへの問い合わせに失敗しました", ex);
            return false;
        }

        if (attendees.Count == 0)
        {
            // pods=0件のままsession_prepareを送るとUnityが必ずsuccess:falseを返すだけなので、
            // 往復せずここで失敗させ、原因(PodID未割当)をログに残す
            Log.Error($"session {sessionId}: PodIDが割り当てられた参加者がいません(予約構成またはmantleエミュレーターのPods設定を確認してください)");
            return false;
        }

        lock (gate)
        {
            phase = SessionPhase.Preparing;
            sid = sessionId;
            attendeeIds = attendees.ToDictionary(a => a.PodId!.Value, a => a.Id);
            warheads = attendees.ToDictionary(a => a.PodId!.Value, a => (int)(a.User?.Warhead ?? DefaultWarheadForGuest));
            seqs = [];
            lastShotAt = [];
            shotId = 0;
            // この時点ではUnityが使うUDPポートが分からない(session_readyで通知される)ので送信先は未設定
            udp.Target = null;
        }

        var pods = attendees.Select(a => new PreparedPod(a.PodId!.Value, a.User?.Warhead ?? DefaultWarheadForGuest)).ToList();
        Log.Info($"session {sessionId} preparing");
        await connection.SendAsync(new SessionPrepare(sessionId, pods), ct);
        return true;
    }

    // Unityの準備ができたらゲーム中にし、mantleの予約をplayingにする。
    // 失敗した(success=false)場合は待機に戻す。mantleはreadyのままなので、画面からもう一度始められる
    async Task OnSessionReadyAsync(UnityInbound message, IUnityConnection connection, CancellationToken ct)
    {
        long[] podIds;
        lock (gate)
        {
            if (phase != SessionPhase.Preparing || sid != message.Sid)
            {
                Log.Error($"unexpected session_ready: sid={message.Sid} (current sid={sid}, phase={phase})");
                return;
            }
            podIds = [.. warheads.Keys];
            if (message.Success)
            {
                phase = SessionPhase.Playing;
                // Unityが通知してきたポートへaim/shotを送る。ポート未通知(0含む)やアドレス不明(エミュレーター)なら送らない
                udp.Target = message.UdpPort is { } port and > 0 && connection.RemoteAddress is { } address
                    ? new IPEndPoint(address, port)
                    : null;
            }
            else
            {
                phase = SessionPhase.Idle;
                udp.Target = null;
            }
        }

        if (!message.Success)
        {
            Log.Error($"session {message.Sid}: session_ready success=false. back to idle");
            return;
        }

        foreach (var podId in podIds) wiimotes.Signal(podId, ReadyBlink, ReadyRumble);
        Log.Info($"session {message.Sid} playing (udp target={(udp.Target is { } t ? t.ToString() : "未設定、aim/shotは送信されません")})");
        // Unityはもう始まっているので、mantleの更新に失敗してもゲームは止めない(終了時にcompletedにする)
        try
        {
            await mantle.UpdateReservationStateAsync(message.Sid, ReservationStatus.Playing, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            Log.Error($"session {message.Sid}: mantleをplayingにするのに失敗しました", ex);
        }
    }

    // ゲーム後: 結果をmantleに登録してUnityに返す
    async Task OnSessionEndAsync(UnityInbound message, IUnityConnection connection, CancellationToken ct)
    {
        // 前のセッションのsession_endが遅れて届くことがあるので、今のセッションのときだけ終了させる。
        // 送信先の変更もセッション開始と同じロックの中で行い、新しいセッションの送信先を消さないようにする。
        // attendeeIdsも今のセッションのものだけ使う(遅れて届いた場合は別のセッションのPod対応表のため使えない)
        Dictionary<long, long>? attendeeIdsForThisSession = null;
        lock (gate)
        {
            if (sid == message.Sid)
            {
                attendeeIdsForThisSession = attendeeIds;
                if (phase != SessionPhase.Idle)
                {
                    phase = SessionPhase.Idle;
                    udp.Target = null;
                }
            }
        }

        var success = true;
        try
        {
            foreach (var pod in message.Pods ?? [])
            {
                if (attendeeIdsForThisSession is null || !attendeeIdsForThisSession.TryGetValue(pod.PodId, out var attendeeId))
                {
                    Log.Error($"session {message.Sid}: unknown pod in session_end result: pod={pod.PodId}");
                    continue;
                }
                // mantleが命中率ミッションを判定できるよう、hitsとまとめてshotsFired/shotsHitも送る
                // (session_endが最終結果なので、hitsが空でも常にこの2つは入った非nullのdictを送る)。
                var result = MergeHits(pod.Hits) ?? [];
                result["shotsFired"] = pod.ShotsFired;
                result["shotsHit"] = pod.ShotsHit;
                await mantle.UpdateAttendeeResultAsync(attendeeId, pod.Score, result, ct);
            }
            await mantle.UpdateReservationStateAsync(message.Sid, ReservationStatus.Done, ct);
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

    // ゲーム中: トリガーを引いた瞬間は、連射の間隔にかかわらずすぐに撃つ(WiimoteHubのスレッドから呼ばれる)
    void OnFired(long podId, PodPointer pointer) => Shoot(podId, pointer, onlyWhenReady: false);

    // ゲーム中: 引きっぱなしの間は、連射の間隔が空くたびに撃つ(WiimoteHubのスレッドから呼ばれる)
    void OnTriggerHeld(long podId, PodPointer pointer) => Shoot(podId, pointer, onlyWhenReady: true);

    // shotを送り、振動とSEでフィードバックする。
    // 間隔は撃つときの特殊弾頭で決めるので、引きっぱなしの途中でelementarioが来ればすぐに変わる
    void Shoot(long podId, PodPointer pointer, bool onlyWhenReady)
    {
        ShotMessage message;
        lock (gate)
        {
            if (phase != SessionPhase.Playing || !warheads.TryGetValue(podId, out var warheadId)) return;

            var now = clock.Elapsed;
            if (onlyWhenReady)
            {
                var due = lastShotAt.GetValueOrDefault(podId) + FireIntervalOf(warheadId);
                if (now < due) return;
                // ポーリングの粒度(約10ms)の分だけ間隔が伸びないよう、予定時刻を撃った時刻とする。遅れすぎていれば今にする
                lastShotAt[podId] = now - due < FireIntervalOf(warheadId) ? due : now;
            }
            else
            {
                lastShotAt[podId] = now;
            }
            message = new ShotMessage(sid, podId, NextSeq(podId), ++shotId, warheadId, pointer.Valid, pointer.X, pointer.Y, pointer.Screen);
        }
        udp.Send(message);
        Log.Info($"shot pod={podId} shotId={message.ShotId} warhead={message.WarheadId}");

        wiimotes.Rumble(podId, ShotRumble);
        // TODO: SEの再生
    }

    static TimeSpan FireIntervalOf(int warheadId) => FireIntervalByWarhead.GetValueOrDefault(warheadId, FireInterval);

    // Unityはhitsを[{kind, count}, ...]の配列で送ってくるので、mantleが受け付ける単一のname->countにまとめる
    static Dictionary<string, long>? MergeHits(IReadOnlyList<HitCount>? hits)
    {
        if (hits is null) return null;
        var merged = new Dictionary<string, long>();
        foreach (var (kind, count) in hits)
            merged[kind] = merged.GetValueOrDefault(kind) + count;
        return merged;
    }

    // aim/shotで共通のPodごとの連番
    long NextSeq(long podId)
    {
        var seq = seqs.GetValueOrDefault(podId) + 1;
        seqs[podId] = seq;
        return seq;
    }
}
