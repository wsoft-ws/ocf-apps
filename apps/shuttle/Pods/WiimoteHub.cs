using System.Diagnostics;
using System.Numerics;
using shuttle.Protocol;
using WiimoteApi;

namespace shuttle.Pods;

/// <param name="Valid">IRが取れない・切断などで座標が信用できないときはfalse</param>
/// <param name="X">0~1</param>
/// <param name="Y">0~1</param>
public readonly record struct PodPointer(bool Valid, double X, double Y, string Screen);

/// <summary>
/// 接続済みのWiiリモコンを検出順にPodIDへ割り当て、専用スレッドでポーリングする。
/// WiimoteApiはスレッドセーフではないので、HIDの読み書きはすべてポーリングスレッドで行う。
/// </summary>
public sealed class WiimoteHub(IReadOnlyList<long> podIds) : IDisposable
{
    static readonly TimeSpan PollInterval = TimeSpan.FromMilliseconds(10);

    /// <summary>照準が動いた(ポーリングスレッドから呼ばれる)</summary>
    public event Action<long, PodPointer>? Aimed;

    /// <summary>トリガー(Bボタン)が押された(ポーリングスレッドから呼ばれる)</summary>
    public event Action<long, PodPointer>? Fired;

    /// <summary>
    /// トリガーを引き続けている。押された直後から、離すまでポーリングのたびに呼ばれる(ポーリングスレッドから呼ばれる)。
    /// 連射の間隔は受け取る側で決める。Wiiリモコンとの通信が途切れている間は呼ばれない
    /// </summary>
    public event Action<long, PodPointer>? TriggerHeld;

    readonly List<PodRemote> remotes = [];
    readonly CancellationTokenSource cts = new();
    Thread? thread;
    volatile IReadOnlyList<PodStatus> statuses = [];

    /// <summary>Podに割り当てたWiiリモコンの最新状態(デバッグ表示用)。任意のスレッドから読める</summary>
    public IReadOnlyList<PodStatus> Statuses => statuses;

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
        }
    }

    void Run()
    {
        try
        {
            HIDapi.hid_init();
            Connect();
            while (!cts.IsCancellationRequested)
            {
                lock (remotes)
                {
                    foreach (var remote in remotes) Poll(remote);
                    statuses = remotes.Select(r => r.Status!).ToArray();
                }
                Thread.Sleep(PollInterval);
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
                statuses = [];
            }
            HIDapi.hid_exit();
        }
    }

    // TODO: 起動後に接続・再接続されたWiiリモコンの扱い。今は起動時に1回だけ検出する
    void Connect()
    {
        WiimoteManager.FindWiimotes();
        var found = WiimoteManager.Wiimotes;
        Log.Info($"Wiimotes found: {found.Count}");

        lock (remotes)
        {
            for (var i = 0; i < found.Count && i < podIds.Count; i++)
            {
                var wiimote = found[i];
                // BASICのIRはレポートに6バイトの拡張データが付くので、モーションプラスの値も一緒に届く
                wiimote.SetupIRCamera(IRDataType.BASIC);
                wiimote.SendPlayerLED(i == 0, i == 1, i == 2, i == 3);
                // モーションプラスの検出はIRの設定が送り終わってから、Pollで行う
                remotes.Add(new PodRemote(podIds[i], wiimote)
                {
                    NextMotionPlusCheck = Stopwatch.GetTimestamp() + Stopwatch.Frequency / 2,
                });
                Log.Info($"pod {podIds[i]} <- {wiimote.Type} {wiimote.hidapi_path}");
            }
        }
    }

    void Poll(PodRemote remote)
    {
        var wiimote = remote.Wiimote;
        var now = Stopwatch.GetTimestamp();
        SetupMotionPlus(remote, now);

        // ポーリングの間に複数のレポートが溜まることがあるので、トリガーの押下と照準の推定はレポートごとに行う。
        // 最後の状態だけを見ると、溜まっていた押下→離しや連続した押下、その間の動きを取りこぼす
        var gyroReady = now >= remote.GyroReadyAt;
        var reports = new List<Report>();
        int ret;
        while ((ret = wiimote.ReadWiimoteData()) > 0) reports.Add(Capture(wiimote, gyroReady));

        // レポートごとの時刻は分からないので、前回のポーリングからの経過時間を等分する。
        // レポートが来ていなくても(値に変化がないと送られてこない)、IRを見失ってからの時間は進める
        var elapsed = remote.LastPoll == 0 ? 0 : Stopwatch.GetElapsedTime(remote.LastPoll, now).TotalSeconds;
        remote.LastPoll = now;
        if (reports.Count == 0 && remote.LastReport is { } last) reports.Add(last);
        foreach (var report in reports)
        {
            remote.Aim = remote.Estimator.Update(new AimSample(elapsed / reports.Count, report.Ir, report.Gyro, report.Accel));
            if (report.Trigger && !remote.LastTrigger) Fired?.Invoke(remote.PodId, ToPointer(remote.Aim));
            remote.LastTrigger = report.Trigger;
            remote.LastReport = report;
        }

        var pointer = ret == 0 ? ToPointer(remote.Aim) : ToPointer(default);
        if (pointer != remote.LastPointer)
        {
            remote.LastPointer = pointer;
            Aimed?.Invoke(remote.PodId, pointer);
        }
        if (ret == 0 && remote.LastTrigger) TriggerHeld?.Invoke(remote.PodId, pointer);

        // RumbleOnは次の出力レポートで反映されるので、状態が変わったときだけ空のレポートを送る
        var rumble = DateTime.UtcNow < remote.RumbleUntil;
        if (rumble != wiimote.RumbleOn)
        {
            wiimote.RumbleOn = rumble;
            wiimote.SendStatusInfoRequest();
        }

        var rawIr = remote.LastReport?.Ir is { } ir ? new PodPointer(true, ir.X, ir.Y, pointer.Screen) : ToPointer(default);
        var gyro = remote.LastReport?.Gyro is null ? GyroState.None
            : remote.Estimator.GyroCalibrated ? GyroState.Active : GyroState.Calibrating;
        var detail = new AimDetail(rawIr, remote.Aim.Source, remote.Aim.Screen, remote.Aim.Heading,
            gyro, remote.Estimator.YawRate, remote.Estimator.GyroGain);
        remote.Status = new PodStatus(
            remote.PodId, $"{wiimote.Type} {wiimote.hidapi_path}", ret == 0, pointer, detail,
            ReadButtons(wiimote), ReadIrDots(wiimote), wiimote.Status.battery_level);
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
            Log.Info($"pod {remote.PodId}: Wii MotionPlus activated{(force ? " (内蔵型のため応答なしで有効化)" : "")}");
            return;
        }

        remote.MotionPlusChecks++;
        if (remote.MotionPlusChecks > MotionPlusChecks)
        {
            Log.Info($"pod {remote.PodId}: Wii MotionPlus not found ({wiimote.Type})。照準はIRのみ、画面は常に中央とみなす");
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
        thread?.Join(TimeSpan.FromSeconds(1));
        cts.Dispose();
    }

    sealed class PodRemote(long podId, Wiimote wiimote)
    {
        public long PodId { get; } = podId;
        public Wiimote Wiimote { get; } = wiimote;
        public PodPointer? LastPointer { get; set; }
        public bool LastTrigger { get; set; }
        public DateTime RumbleUntil { get; set; }
        public PodStatus? Status { get; set; }
        public AimEstimator Estimator { get; } = new();
        public AimEstimate Aim { get; set; }
        public Report? LastReport { get; set; }
        public long LastPoll { get; set; }
        public bool MotionPlusActivated { get; set; }
        public int MotionPlusChecks { get; set; }
        public long NextMotionPlusCheck { get; set; }
        public long GyroReadyAt { get; set; } = long.MaxValue;
    }
}
