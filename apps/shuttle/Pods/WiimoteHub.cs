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
                wiimote.SetupIRCamera(IRDataType.BASIC);
                wiimote.SendPlayerLED(i == 0, i == 1, i == 2, i == 3);
                remotes.Add(new PodRemote(podIds[i], wiimote));
                Log.Info($"pod {podIds[i]} <- {wiimote.Type} {wiimote.hidapi_path}");
            }
        }
    }

    void Poll(PodRemote remote)
    {
        var wiimote = remote.Wiimote;
        // ポーリングの間に複数のレポートが溜まることがあるので、トリガーの押下はレポートごとに判定する。
        // 最後の状態だけを見ると、溜まっていた押下→離しや連続した押下を取りこぼす
        int ret;
        while ((ret = wiimote.ReadWiimoteData()) > 0)
        {
            var trigger = wiimote.Button.b;
            if (trigger && !remote.LastTrigger) Fired?.Invoke(remote.PodId, ReadPointer(wiimote, connected: true));
            remote.LastTrigger = trigger;
        }

        var pointer = ReadPointer(wiimote, connected: ret == 0);
        if (pointer != remote.LastPointer)
        {
            remote.LastPointer = pointer;
            Aimed?.Invoke(remote.PodId, pointer);
        }

        // RumbleOnは次の出力レポートで反映されるので、状態が変わったときだけ空のレポートを送る
        var rumble = DateTime.UtcNow < remote.RumbleUntil;
        if (rumble != wiimote.RumbleOn)
        {
            wiimote.RumbleOn = rumble;
            wiimote.SendStatusInfoRequest();
        }

        remote.Status = new PodStatus(
            remote.PodId, $"{wiimote.Type} {wiimote.hidapi_path}", ret == 0, pointer,
            ReadButtons(wiimote), ReadIrDots(wiimote), wiimote.Status.battery_level);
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

    static PodPointer ReadPointer(Wiimote wiimote, bool connected)
    {
        // TODO: どのスクリーン(left|center|right)を狙っているかの判定方法
        const string screen = ScreenName.Center;

        if (!connected) return new(false, 0, 0, screen);
        var pos = wiimote.Ir.GetPointingPosition();
        var valid = pos[0] >= 0 && pos[1] >= 0;
        return valid ? new(true, pos[0], pos[1], screen) : new(false, 0, 0, screen);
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
    }
}
