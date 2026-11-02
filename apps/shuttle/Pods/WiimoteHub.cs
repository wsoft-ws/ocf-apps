using System.Collections.Concurrent;
using System.Diagnostics;
using System.Numerics;
using shuttle.Protocol;
using WiimoteApi;

namespace shuttle.Pods;

/// <param name="Valid">IRが取れない・切断などで座標が信用できないときはfalse</param>
/// <param name="X">0~1</param>
/// <param name="Y">0~1</param>
public readonly record struct PodPointer(bool Valid, double X, double Y, string Screen);

/// <summary>検出したWiiリモコンと仮想デバイス(Podの割り当て画面用)</summary>
/// <param name="Device">MACアドレスか仮想デバイスのID。MACアドレスが取れなかったときはnull</param>
/// <param name="PodId">割り当てたPodID。割り当てていなければnull</param>
/// <param name="Battery">電池残量(0~255)。仮想デバイスは常に255</param>
public sealed record WiimoteDevice(string? Device, string Type, long? PodId, byte Battery);

/// <summary>
/// 接続済みのWiiリモコンと仮想デバイスをPodIDへ割り当て、専用スレッドでポーリングする。
/// 対応(PodAssignments)があればそれに従い、なければ検出順のWiiリモコンにfallbackPodIdsを割り当てる。
/// 仮想デバイスは対応に書いたものだけ作り、Wiiリモコンと同じイベントを出す。
/// WiimoteApiはスレッドセーフではないので、HIDの読み書きはすべてポーリングスレッドで行う。
/// </summary>
public sealed class WiimoteHub(IReadOnlyList<long> fallbackPodIds, IReadOnlyList<PodAssignment> assignments) : IDisposable
{
    static readonly TimeSpan PollInterval = TimeSpan.FromMilliseconds(10);
    static readonly TimeSpan IdentifyRumble = TimeSpan.FromSeconds(1);
    // 点滅中にLEDを点ける・消すを切り替える間隔
    static readonly TimeSpan BlinkHalfPeriod = TimeSpan.FromMilliseconds(125);
    const byte AllLeds = 0b1111;
    static readonly TimeSpan StatusInterval = TimeSpan.FromSeconds(3);
    static readonly TimeSpan ScanInterval = TimeSpan.FromSeconds(2);
    static readonly TimeSpan InputTimeout = TimeSpan.FromSeconds(5);
    static readonly TimeSpan DisconnectTimeout = TimeSpan.FromSeconds(12);

    /// <summary>照準が動いた(ポーリングスレッドから呼ばれる)</summary>
    public event Action<long, PodPointer>? Aimed;

    /// <summary>トリガー(Bボタン)が押された(ポーリングスレッドから呼ばれる)</summary>
    public event Action<long, PodPointer>? Fired;

    /// <summary>
    /// トリガーを引き続けている。押された直後から、離すまでポーリングのたびに呼ばれる(ポーリングスレッドから呼ばれる)。
    /// 連射の間隔は受け取る側で決める。Wiiリモコンとの通信が途切れている間は呼ばれない
    /// </summary>
    public event Action<long, PodPointer>? TriggerHeld;

    // 検出したすべてのWiiリモコン。Podに割り当てていないものもレポートを読み捨てるためにポーリングする
    readonly List<PodRemote> remotes = [];
    // Podに割り当てた仮想デバイス。remotesのロックで守る
    readonly List<VirtualPod> virtuals = [];
    readonly Dictionary<string, long> fallbackAssignments = new();
    readonly CancellationTokenSource cts = new();
    // 画面からの操作。HIDに触れるのでポーリングスレッドで実行する
    readonly ConcurrentQueue<Action> requests = new();
    IReadOnlyList<PodAssignment> assignments = assignments;
    Thread? thread;
    volatile IReadOnlyList<PodStatus> statuses = [];
    volatile IReadOnlyList<WiimoteDevice> devices = [];
    volatile IReadOnlyList<VirtualPod> virtualPods = [];

    /// <summary>Podに割り当てたWiiリモコン・仮想デバイスの最新状態(デバッグ表示用)。任意のスレッドから読める</summary>
    public IReadOnlyList<PodStatus> Statuses => statuses;

    /// <summary>検出したWiiリモコンと仮想デバイスの一覧(Podの割り当て画面用)。任意のスレッドから読める</summary>
    public IReadOnlyList<WiimoteDevice> Devices => devices;

    /// <summary>Podに割り当てた仮想デバイス(PodIDの小さい順)。任意のスレッドから読める</summary>
    public IReadOnlyList<VirtualPod> VirtualPods => virtualPods;

    /// <summary>仮想デバイスの割り当てが変わった(ポーリングスレッドから呼ばれる)</summary>
    public event Action? VirtualPodsChanged;

    public void Start()
    {
        thread = new Thread(Run) { IsBackground = true, Name = "WiimoteHub" };
        thread.Start();
    }

    /// <summary>指定したPodのWiiリモコンを一定時間振動させる</summary>
    public void Rumble(long podId, TimeSpan duration)
    {
        lock (remotes)
        {
            if (remotes.Find(r => r.PodId == podId) is { } remote)
                remote.RumbleUntil = DateTime.UtcNow + duration;
            if (virtuals.Find(v => v.PodId == podId) is { } pod)
                pod.RumbleUntil = DateTime.UtcNow + duration;
        }
    }

    /// <summary>
    /// 指定したPodのWiiリモコンのLEDをすべて一定時間点滅させ、振動させる(セッション開始の合図)。
    /// 点滅が終わるとPodの順番を示すLEDに戻る。仮想デバイスは振動(枠が光る)だけ
    /// </summary>
    public void Signal(long podId, TimeSpan blink, TimeSpan rumble)
    {
        lock (remotes)
        {
            if (remotes.Find(r => r.PodId == podId) is { } remote)
            {
                remote.BlinkUntil = DateTime.UtcNow + blink;
                remote.RumbleUntil = DateTime.UtcNow + rumble;
            }
            if (virtuals.Find(v => v.PodId == podId) is { } pod)
                pod.RumbleUntil = DateTime.UtcNow + rumble;
        }
    }

    /// <summary>指定したWiiリモコン(MACアドレス)・仮想デバイスを振動させ、どれがどのリモコンか分かるようにする</summary>
    public void Identify(string device)
    {
        lock (remotes)
        {
            if (remotes.Find(r => r.Mac == device) is { } remote)
                remote.RumbleUntil = DateTime.UtcNow + IdentifyRumble;
            if (virtuals.Find(v => v.Device == device) is { } pod)
                pod.RumbleUntil = DateTime.UtcNow + IdentifyRumble;
        }
    }

    /// <summary>デバイスとPodIDの対応を差し替え、Wiiリモコン・仮想デバイスを割り当て直す</summary>
    public void SetAssignments(IReadOnlyList<PodAssignment> value) => requests.Enqueue(() =>
    {
        assignments = value;
        lock (remotes) Assign();
    });

    /// <summary>起動後にペアリングしたWiiリモコンを探す。見つかったものは今の対応で割り当てる</summary>
    public void Rescan() => requests.Enqueue(Connect);

    void Run()
    {
        try
        {
            HIDapi.hid_init();
            long nextScan = 0;
            while (!cts.IsCancellationRequested)
            {
                while (requests.TryDequeue(out var request))
                {
                    try { request(); }
                    catch (Exception ex) { Log.Error("Wiimote request failed", ex); }
                }
                var now = Stopwatch.GetTimestamp();
                if (now >= nextScan)
                {
                    try { Connect(); }
                    catch (Exception ex) { Log.Error("Wiimote scan failed; will retry", ex); }
                    nextScan = Stopwatch.GetTimestamp() + (long)(ScanInterval.TotalSeconds * Stopwatch.Frequency);
                }
                lock (remotes)
                {
                    foreach (var remote in remotes.ToArray())
                    {
                        try { Poll(remote); }
                        catch (Exception ex)
                        {
                            Log.Error($"{remote.Label}: connection lost; will retry", ex);
                            WiimoteManager.Cleanup(remote.Wiimote);
                            remotes.Remove(remote);
                            if (remote.PodId is { } pod) Aimed?.Invoke(pod, ToPointer(default));
                        }
                    }
                    foreach (var pod in virtuals) PollVirtual(pod);
                    statuses = remotes.Where(r => r.PodId is not null).Select(r => r.Status!)
                        .Concat(virtuals.Select(VirtualStatus))
                        .OrderBy(s => s.PodId)
                        .ToArray();
                    UpdateDevices();
                }
                cts.Token.WaitHandle.WaitOne(PollInterval);
            }
        }
        catch (Exception ex)
        {
            Log.Error("Wiimote polling stopped", ex);
        }
        finally
        {
            lock (remotes)
            {
                foreach (var remote in remotes) WiimoteManager.Cleanup(remote.Wiimote);
                remotes.Clear();
                virtuals.Clear();
                statuses = [];
                devices = [];
                virtualPods = [];
            }
            HIDapi.hid_exit();
        }
    }

    void Connect()
    {
        WiimoteManager.FindWiimotes();
        var found = WiimoteManager.Wiimotes;

        lock (remotes)
        {
            var added = false;
            foreach (var wiimote in found)
            {
                if (remotes.Exists(r => r.Wiimote == wiimote)) continue;
                // BASICのIRはレポートに6バイトの拡張データが付くので、モーションプラスの値も一緒に届く
                wiimote.SetupIRCamera(IRDataType.BASIC);
                // モーションプラスの検出はIRの設定が送り終わってから、Pollで行う
                remotes.Add(new PodRemote(wiimote, PodAssignments.NormalizeMac(wiimote.hidapi_serial))
                {
                    NextMotionPlusCheck = Stopwatch.GetTimestamp() + Stopwatch.Frequency / 2,
                });
                added = true;
            }
            if (added)
            {
                Log.Info($"Wiimotes found: {remotes.Count}");
                Assign();
            }
        }
    }

    // 対応があればMACアドレスで、なければ検出順にPodIDを割り当て、LEDでPodの順番を示す。
    // 仮想デバイスは対応に書いたものを作り直す。remotesのロック中に呼ぶ
    void Assign()
    {
        var byDevice = assignments.ToDictionary(a => a.Device, a => a);
        for (var i = 0; i < remotes.Count; i++)
        {
            var remote = remotes[i];
            var assignment = remote.Mac is { } assignedMac ? byDevice.GetValueOrDefault(assignedMac) : null;
            long? podId = byDevice.Count > 0
                ? assignment?.PodId
                : remote.Mac is { } remembered && fallbackAssignments.TryGetValue(remembered, out var previous) ? previous
                : fallbackPodIds.Where(id => !fallbackAssignments.ContainsValue(id)
                    && !remotes.Any(r => r != remote && r.PodId == id)).Select(id => (long?)id).FirstOrDefault();
            if (byDevice.Count == 0 && remote.Mac is { } fallbackMac && podId is { } fallback)
                fallbackAssignments[fallbackMac] = fallback;
            remote.CenterOnly = assignment?.CenterOnly ?? false;
            remote.Estimator.CenterOnly = remote.CenterOnly;
            remote.Estimator.RumbleSuppressThreshold = assignment?.RumbleSuppressThreshold ?? 0.01;
            if (podId == remote.PodId && remote.Assigned) continue;

            remote.PodId = podId;
            remote.Assigned = true;
            remote.LastPointer = null;
            remote.LastTrigger = false;
            Log.Info(podId is { } p
                ? $"pod {p} <- {remote.Label}"
                : $"unassigned: {remote.Label}");
        }

        // LEDはPodIDの小さい順に1~4番目を点ける。割り当てていないリモコンは消す
        var order = remotes.Where(r => r.PodId is not null).OrderBy(r => r.PodId).ToList();
        foreach (var remote in remotes)
        {
            var n = order.IndexOf(remote);
            remote.PlayerLeds = n is >= 0 and < 4 ? (byte)(1 << n) : (byte)0;
            // 点滅中なら、点滅が終わったときにPollで新しいLEDにする
            if (DateTime.UtcNow >= remote.BlinkUntil) SendLeds(remote, remote.PlayerLeds);
        }

        AssignVirtuals();
        UpdateDevices();
    }

    // 対応に書いた仮想デバイスを作る。PodIDが変わっただけなら同じものを使い続ける(画面の操作中の状態を保つ)
    void AssignVirtuals()
    {
        var wanted = assignments.Where(a => PodAssignments.IsVirtual(a.Device)).OrderBy(a => a.PodId).ToList();
        var changed = wanted.Count != virtuals.Count;
        var next = new List<VirtualPod>();
        foreach (var a in wanted)
        {
            var pod = virtuals.Find(v => v.Device == a.Device);
            if (pod is null || pod.PodId != a.PodId)
            {
                pod ??= new VirtualPod(a.Device, a.PodId);
                pod.PodId = a.PodId;
                pod.LastPointer = null;
                changed = true;
                Log.Info($"pod {a.PodId} <- {a.Device} (仮想)");
            }
            next.Add(pod);
        }
        foreach (var removed in virtuals.Except(next)) Log.Info($"unassigned: {removed.Device} (仮想)");

        virtuals.Clear();
        virtuals.AddRange(next);
        if (!changed) return;
        virtualPods = virtuals.ToArray();
        VirtualPodsChanged?.Invoke();
    }

    // 仮想デバイスの照準とトリガーを、Wiiリモコンと同じイベントにする。
    // Firedは押された回数だけ出し、ポーリングの間に押して離しても1発撃てるようにする
    void PollVirtual(VirtualPod pod)
    {
        var (pointer, held, presses) = pod.Take();
        for (var i = 0; i < presses; i++) Fired?.Invoke(pod.PodId, pointer);
        if (pointer != pod.LastPointer)
        {
            pod.LastPointer = pointer;
            Aimed?.Invoke(pod.PodId, pointer);
        }
        if (held) TriggerHeld?.Invoke(pod.PodId, pointer);
    }

    static PodStatus VirtualStatus(VirtualPod pod)
    {
        var pointer = pod.LastPointer ?? ToPointer(default);
        var side = pointer.Screen switch
        {
            ScreenName.Left => ScreenSide.Left,
            ScreenName.Right => ScreenSide.Right,
            _ => ScreenSide.Center,
        };
        var detail = new AimDetail(pointer, pointer.Valid ? AimSource.Ir : AimSource.None, side, (int)side * 90, GyroState.None, 0, (1, 1));
        return new PodStatus(pod.PodId, $"仮想 {pod.Device}", true, pointer, detail, default, [], byte.MaxValue);
    }

    // remotesのロック中に呼ぶ
    void UpdateDevices() =>
        devices = remotes.Select(r => new WiimoteDevice(r.Mac, r.Wiimote.Type.ToString(), r.PodId, r.Wiimote.Status.battery_level))
            .Concat(virtuals.Select(v => new WiimoteDevice(v.Device, "仮想", v.PodId, byte.MaxValue)))
            .ToArray();

    void Poll(PodRemote remote)
    {
        var wiimote = remote.Wiimote;
        var now = Stopwatch.GetTimestamp();
        SetupMotionPlus(remote, now);

        // ポーリングの間に複数のレポートが溜まることがあるので、トリガーの押下と照準の推定はレポートごとに行う。
        // 最後の状態だけを見ると、溜まっていた押下→離しや連続した押下、その間の動きを取りこぼす
        var gyroReady = now >= remote.GyroReadyAt;
        var reports = new List<Report>();
        // 1台のレポートが溜まっていても、他のリモコンや終了処理を待たせ続けない。
        int ret = 0;
        for (var count = 0; count < 128; count++)
        {
            ret = wiimote.ReadWiimoteData();
            if (ret <= 0) break;
            remote.LastReceived = now;
            reports.Add(Capture(wiimote, gyroReady));
        }
        if (ret < 0) throw new IOException($"HID read failed ({ret})");
        var silence = Stopwatch.GetElapsedTime(remote.LastReceived, now);
        if (silence >= DisconnectTimeout) throw new IOException("Wiiリモコンが12秒間応答しませんでした");
        var responsive = silence < InputTimeout;

        UpdateButtonMode(remote, wiimote.Button);
        if (remote.ButtonModeActive)
        {
            PollButtonMode(remote, wiimote, now);
            return;
        }

        // レポートごとの時刻は分からないので、前回のポーリングからの経過時間を等分する。
        // レポートが来ていなくても(値に変化がないと送られてこない)、IRを見失ってからの時間は進める
        var elapsed = remote.LastPoll == 0 ? 0 : Stopwatch.GetElapsedTime(remote.LastPoll, now).TotalSeconds;
        remote.LastPoll = now;
        var rumbleActive = DateTime.UtcNow < remote.RumbleUntil;
        if (responsive && reports.Count == 0 && remote.LastReport is { } last)
            remote.Aim = remote.Estimator.Update(new AimSample(elapsed, last.Ir, last.Gyro, last.Accel, IsFresh: false, RumbleActive: rumbleActive));
        if (!responsive) remote.LastTrigger = false;
        // Podに割り当てていないリモコンも照準の推定は続け(ジャイロの学習を保つ)、イベントだけ出さない
        var podId = remote.PodId;
        foreach (var report in reports)
        {
            remote.Aim = remote.Estimator.Update(new AimSample(elapsed / reports.Count, report.Ir, report.Gyro, report.Accel, RumbleActive: rumbleActive));
            if (podId is { } firedPod && report.Trigger && !remote.LastTrigger) Fired?.Invoke(firedPod, ToPointer(remote.Aim));
            remote.LastTrigger = report.Trigger;
            remote.LastReport = report;
        }

        var pointer = responsive ? ToPointer(remote.Aim) : ToPointer(default);
        if (podId is { } aimedPod && pointer != remote.LastPointer)
        {
            remote.LastPointer = pointer;
            Aimed?.Invoke(aimedPod, pointer);
        }
        if (podId is { } heldPod && responsive && remote.LastTrigger) TriggerHeld?.Invoke(heldPod, pointer);

        UpdateRumbleAndStatus(remote, wiimote, now);

        var rawIr = remote.LastReport?.Ir is { } ir ? new PodPointer(true, ir.X, ir.Y, pointer.Screen) : ToPointer(default);
        var gyro = remote.LastReport?.Gyro is null ? GyroState.None
            : remote.Estimator.GyroCalibrated ? GyroState.Active : GyroState.Calibrating;
        var detail = new AimDetail(rawIr, remote.Aim.Source, remote.Aim.Screen, remote.Aim.Heading,
            gyro, remote.Estimator.YawRate, remote.Estimator.GyroGain);
        remote.Status = new PodStatus(
            podId ?? 0, remote.Label, responsive, pointer, detail,
            responsive ? ReadButtons(wiimote) : default, responsive ? ReadIrDots(wiimote) : [], wiimote.Status.battery_level);
    }

    // Homeボタンの押下エッジでボタン入力モードに入る。ボタンモード中はHomeを画面(中央)の選択に使うので、
    // モードに入る判定とは別に扱う。Aボタンの押下エッジでボタンモードを抜ける。
    // 通常モード(ボタンモードでないとき)にAを押すと、画面をcenterへ戻す(リセンター)
    static void UpdateButtonMode(PodRemote remote, ButtonData button)
    {
        var homeEdge = button.home && !remote.LastHome;
        var aEdge = button.a && !remote.LastA;
        var minusEdge = button.minus && !remote.LastMinus;
        var plusEdge = button.plus && !remote.LastPlus;
        remote.LastHome = button.home;
        remote.LastA = button.a;
        remote.LastMinus = button.minus;
        remote.LastPlus = button.plus;

        if (!remote.ButtonModeActive)
        {
            if (homeEdge) remote.ButtonModeActive = true;
            else if (aEdge) remote.Estimator.ResetToCenter();
            return;
        }

        if (aEdge)
        {
            remote.ButtonModeActive = false;
            return;
        }

        if (homeEdge) remote.ButtonModeScreen = ScreenName.Center;
        else if (minusEdge && !remote.CenterOnly) remote.ButtonModeScreen = ScreenName.Left;
        else if (plusEdge && !remote.CenterOnly) remote.ButtonModeScreen = ScreenName.Right;
    }

    // ポーリングのたびに十字キーの方向へ照準を動かす速度(0~1の画面全体を1秒で何回横断するか)
    const double ButtonModeSpeed = 1.0;

    // ボタン入力モード中は十字キーで照準を動かす(IR・ジャイロは使わず、常にvalid)。発射は本体のBボタン
    void PollButtonMode(PodRemote remote, Wiimote wiimote, long now)
    {
        var button = wiimote.Button;
        var elapsed = remote.LastPoll == 0 ? 0 : Stopwatch.GetElapsedTime(remote.LastPoll, now).TotalSeconds;
        remote.LastPoll = now;

        if (button.d_left) remote.ButtonModeX -= ButtonModeSpeed * elapsed;
        if (button.d_right) remote.ButtonModeX += ButtonModeSpeed * elapsed;
        if (button.d_up) remote.ButtonModeY += ButtonModeSpeed * elapsed;
        if (button.d_down) remote.ButtonModeY -= ButtonModeSpeed * elapsed;
        remote.ButtonModeX = Math.Clamp(remote.ButtonModeX, 0, 1);
        remote.ButtonModeY = Math.Clamp(remote.ButtonModeY, 0, 1);

        var pointer = new PodPointer(true, remote.ButtonModeX, remote.ButtonModeY, remote.ButtonModeScreen);
        var podId = remote.PodId;
        var trigger = button.b;

        if (podId is { } firedPod && trigger && !remote.LastTrigger) Fired?.Invoke(firedPod, pointer);
        remote.LastTrigger = trigger;

        if (podId is { } aimedPod && pointer != remote.LastPointer)
        {
            remote.LastPointer = pointer;
            Aimed?.Invoke(aimedPod, pointer);
        }
        if (podId is { } heldPod && trigger) TriggerHeld?.Invoke(heldPod, pointer);

        UpdateRumbleAndStatus(remote, wiimote, now);

        var screen = remote.ButtonModeScreen switch
        {
            ScreenName.Left => ScreenSide.Left,
            ScreenName.Right => ScreenSide.Right,
            _ => ScreenSide.Center,
        };
        var detail = new AimDetail(pointer, AimSource.Button, screen, (int)screen * 90, GyroState.None, 0, (1, 1));
        remote.Status = new PodStatus(
            podId ?? 0, remote.Label, true, pointer, detail,
            ReadButtons(wiimote), ReadIrDots(wiimote), wiimote.Status.battery_level);
    }

    // RumbleOnは次の出力レポートで反映されるので、状態が変わったときだけ空のレポートを送る。
    // 電池残量はステータスの応答でしか更新されないので、一定間隔でも問い合わせる。
    // LEDも点滅中・点滅の終わりで変わるときだけ送る
    static void UpdateRumbleAndStatus(PodRemote remote, Wiimote wiimote, long now)
    {
        var utcNow = DateTime.UtcNow;
        var rumble = utcNow < remote.RumbleUntil;
        if (rumble != wiimote.RumbleOn || now >= remote.NextStatusRequest)
        {
            wiimote.RumbleOn = rumble;
            wiimote.SendStatusInfoRequest();
            remote.NextStatusRequest = now + (long)(StatusInterval.TotalSeconds * Stopwatch.Frequency);
        }

        var leds = remote.PlayerLeds;
        if (utcNow < remote.BlinkUntil)
        {
            // 点滅の終わりから数えて、点ける・消すを切り替える(最後は消えた状態からPodのLEDに戻る)
            var phase = (long)((remote.BlinkUntil - utcNow) / BlinkHalfPeriod);
            leds = phase % 2 == 1 ? AllLeds : (byte)0;
        }
        if (leds != remote.SentLeds) SendLeds(remote, leds);
    }

    static void SendLeds(PodRemote remote, byte leds)
    {
        remote.Wiimote.SendPlayerLED((leds & 1) != 0, (leds & 2) != 0, (leds & 4) != 0, (leds & 8) != 0);
        remote.SentLeds = leds;
    }

    // モーションプラスを検出して1度だけ有効化する。
    // 問い合わせ(レジスタの読み出し)には応答が返らないことがあるので、見つかるまで1秒おきに問い合わせ直す。
    // 内蔵型(WIIMOTEPLUS)なら必ず付いているので、何度か問い合わせても応答がなければそのまま有効化する
    const int MotionPlusChecks = 5;
    const int MotionPlusChecksBeforeForce = 3;

    static void SetupMotionPlus(PodRemote remote, long now)
    {
        if (remote.MotionPlusActivated || remote.MotionPlusChecks > MotionPlusChecks || now < remote.NextMotionPlusCheck) return;
        var wiimote = remote.Wiimote;

        var force = wiimote.Type == WiimoteType.WIIMOTEPLUS && remote.MotionPlusChecks >= MotionPlusChecksBeforeForce;
        if (wiimote.wmp_attached || force)
        {
            wiimote.ActivateWiiMotionPlus();
            remote.MotionPlusActivated = true;
            // 有効化の直後は値が安定しないので少し待ってから使う
            remote.GyroReadyAt = now + Stopwatch.Frequency;
            Log.Info($"{remote.Label}: Wii MotionPlus activated{(force ? " (内蔵型のため応答なしで有効化)" : "")}");
            return;
        }

        remote.MotionPlusChecks++;
        if (remote.MotionPlusChecks > MotionPlusChecks)
        {
            Log.Info($"{remote.Label}: Wii MotionPlus not found ({wiimote.Type})。照準はIRのみ、画面は常に中央とみなす");
            return;
        }
        wiimote.RequestIdentifyWiiMotionPlus();
        remote.NextMotionPlusCheck = now + Stopwatch.Frequency;
    }

    // 1レポート分の、照準とトリガーに使う値
    readonly record struct Report(Vector2? Ir, GyroSample? Gyro, Vector3 Accel, bool Trigger);

    static Report Capture(Wiimote wiimote, bool gyroReady)
    {
        var pos = wiimote.Ir.GetPointingPosition();
        Vector2? ir = pos[0] >= 0 && pos[1] >= 0 ? new(pos[0], pos[1]) : null;
        var mp = gyroReady ? wiimote.MotionPlus : null;
        GyroSample? gyro = mp is null ? null : new(mp.YawSpeedRaw, mp.PitchSpeedRaw, mp.YawSlow, mp.PitchSlow);
        var accel = wiimote.Accel.GetCalibratedAccelData();
        return new(ir, gyro, new Vector3(accel[0], accel[1], accel[2]), wiimote.Button.b);
    }

    static PodPointer ToPointer(AimEstimate aim)
    {
        var screen = aim.Screen switch
        {
            ScreenSide.Left => ScreenName.Left,
            ScreenSide.Right => ScreenName.Right,
            _ => ScreenName.Center,
        };
        return aim.Valid ? new(true, aim.X, aim.Y, screen) : new(false, 0, 0, screen);
    }

    static WiimoteButtons ReadButtons(Wiimote wiimote)
    {
        var b = wiimote.Button;
        return new(b.a, b.b, b.one, b.two, b.plus, b.minus, b.home, b.d_up, b.d_down, b.d_left, b.d_right);
    }

    // IRカメラの生データ。見えていない点は-1になっている
    static IrDot[] ReadIrDots(Wiimote wiimote)
    {
        var ir = wiimote.Ir.ir;
        var dots = new List<IrDot>(4);
        for (var i = 0; i < ir.GetLength(0); i++)
        {
            if (ir[i, 0] >= 0 && ir[i, 1] >= 0) dots.Add(new IrDot(ir[i, 0], ir[i, 1]));
        }
        return [.. dots];
    }

    public void Dispose()
    {
        cts.Cancel();
        thread?.Join();
        cts.Dispose();
    }

    sealed class PodRemote(Wiimote wiimote, string? mac)
    {
        public Wiimote Wiimote { get; } = wiimote;
        public string? Mac { get; } = mac;
        /// <summary>割り当てたPodID。nullなら割り当てていない(イベントを出さない)</summary>
        public long? PodId { get; set; }
        /// <summary>一度でも割り当てを決めたか(新しく見つかったリモコンを未割り当てとしてログに出すため)</summary>
        public bool Assigned { get; set; }
        /// <summary>trueなら左右の画面へ移らず、常に中央を狙っているものとして扱う</summary>
        public bool CenterOnly { get; set; }
        /// <summary>ログ・デバッグ表示用の名前</summary>
        public string Label => $"{Wiimote.Type} {Mac ?? Wiimote.hidapi_path}";
        public PodPointer? LastPointer { get; set; }
        public bool LastTrigger { get; set; }
        public DateTime RumbleUntil { get; set; }
        /// <summary>LEDをすべて点滅させる時刻まで</summary>
        public DateTime BlinkUntil { get; set; }
        /// <summary>Podの順番を示すLED(下位ビットから1~4番目)</summary>
        public byte PlayerLeds { get; set; }
        /// <summary>最後にリモコンへ送ったLED</summary>
        public byte SentLeds { get; set; }
        public PodStatus? Status { get; set; }
        public AimEstimator Estimator { get; } = new();
        public AimEstimate Aim { get; set; }
        public Report? LastReport { get; set; }
        public long LastPoll { get; set; }
        public long LastReceived { get; set; } = Stopwatch.GetTimestamp();
        public bool MotionPlusActivated { get; set; }
        public int MotionPlusChecks { get; set; }
        public long NextMotionPlusCheck { get; set; }
        public long GyroReadyAt { get; set; } = long.MaxValue;
        public long NextStatusRequest { get; set; }

        /// <summary>Homeボタンで入る、十字キーで照準を操作するモード</summary>
        public bool ButtonModeActive { get; set; }
        /// <summary>ボタンモード中に-/Home/+で選んでいる画面。モードに入った直後は中央</summary>
        public string ButtonModeScreen { get; set; } = ScreenName.Center;
        public double ButtonModeX { get; set; } = 0.5;
        public double ButtonModeY { get; set; } = 0.5;
        public bool LastHome { get; set; }
        public bool LastA { get; set; }
        public bool LastMinus { get; set; }
        public bool LastPlus { get; set; }
    }
}
