using shuttle.Pods;
using shuttle.Protocol;

namespace shuttle;

/// <summary>
/// 仮想デバイスをマウスで操作する画面。Podに割り当てた仮想デバイスを1行ずつ、3画面(左側面・中央・右側面)で並べる。
/// 画面の上でマウスを動かすと照準(aim)、左クリックがトリガー(押しっぱなしで連射)になる。画面の外に出ると照準は無効になる。
/// </summary>
public sealed class VirtualPodForm : Form
{
    static readonly (string Screen, string Label)[] Screens =
    [
        (ScreenName.Left, "左側面"),
        (ScreenName.Center, "中央"),
        (ScreenName.Right, "右側面"),
    ];

    readonly WiimoteHub wiimotes;
    readonly System.Windows.Forms.Timer timer = new() { Interval = 33 };
    readonly TableLayoutPanel rows = new() { Dock = DockStyle.Fill, ColumnCount = 1, Padding = new Padding(8) };
    readonly List<VirtualScreen> screens = [];

    public VirtualPodForm(WiimoteHub wiimotes)
    {
        this.wiimotes = wiimotes;
        Text = "仮想デバイス";
        ClientSize = new Size(1080, 360);
        MinimumSize = new Size(600, 240);
        Controls.Add(rows);

        Rebuild();
        wiimotes.VirtualPodsChanged += OnVirtualPodsChanged;
        timer.Tick += (_, _) => screens.ForEach(s => s.Invalidate());
        timer.Start();
    }

    // ポーリングスレッドから呼ばれるのでUIスレッドに移す
    void OnVirtualPodsChanged()
    {
        if (!IsHandleCreated || IsDisposed) return;
        BeginInvoke(Rebuild);
    }

    void Rebuild()
    {
        rows.SuspendLayout();
        rows.Controls.Clear();
        rows.RowStyles.Clear();
        screens.Clear();

        var pods = wiimotes.VirtualPods;
        rows.RowCount = Math.Max(pods.Count, 1);
        if (pods.Count == 0)
        {
            rows.Controls.Add(new Label
            {
                Text = "Podに割り当てた仮想デバイスがありません。「設定 → Podの割り当て」で追加してください。",
                AutoSize = true,
                ForeColor = SystemColors.GrayText,
            });
        }
        foreach (var pod in pods)
        {
            rows.RowStyles.Add(new RowStyle(SizeType.Percent, 100f / pods.Count));
            rows.Controls.Add(BuildRow(pod));
        }
        rows.ResumeLayout();
    }

    Control BuildRow(VirtualPod pod)
    {
        var row = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 3, RowCount = 2, Margin = new Padding(0, 0, 0, 8) };
        row.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        row.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        for (var i = 0; i < 3; i++) row.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f / 3));

        var header = new Label
        {
            Text = $"Pod {pod.PodId} ({pod.Device})  マウスで照準、左クリックでトリガー(押しっぱなしで連射)",
            AutoSize = true,
            Font = new Font(Font, FontStyle.Bold),
            Margin = new Padding(3, 3, 3, 4),
        };
        row.Controls.Add(header, 0, 0);
        row.SetColumnSpan(header, 3);

        for (var i = 0; i < Screens.Length; i++)
        {
            var screen = new VirtualScreen(pod, Screens[i].Screen, Screens[i].Label) { Dock = DockStyle.Fill };
            screens.Add(screen);
            row.Controls.Add(screen, i, 1);
        }
        return row;
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        wiimotes.VirtualPodsChanged -= OnVirtualPodsChanged;
        timer.Dispose();
        // 押しっぱなしのまま閉じても連射が続かないようにする
        foreach (var pod in wiimotes.VirtualPods)
        {
            pod.Release();
            pod.SetPointer(pod.Pointer with { Valid = false });
        }
        base.OnFormClosed(e);
    }

    // 操作中にUnityなどからフォーカスを奪わないよう、開いたときもクリックしたときもアクティブにしない
    protected override bool ShowWithoutActivation => true;

    const int WM_MOUSEACTIVATE = 0x0021;
    const int MA_NOACTIVATE = 3;
    const int HTCLIENT = 1;

    protected override void WndProc(ref Message m)
    {
        // タイトルバーなどクライアント領域の外をクリックしたときは、普通にアクティブにする(移動・閉じるのため)
        if (m.Msg == WM_MOUSEACTIVATE && (short)(m.LParam.ToInt64() & 0xFFFF) == HTCLIENT)
        {
            m.Result = MA_NOACTIVATE;
            return;
        }
        base.WndProc(ref m);
    }

    /// <summary>仮想デバイスの1画面。座標は左下原点の0~1に変換してaimにする</summary>
    sealed class VirtualScreen : Control
    {
        readonly VirtualPod pod;
        readonly string screen;
        readonly string label;

        public VirtualScreen(VirtualPod pod, string screen, string label)
        {
            this.pod = pod;
            this.screen = screen;
            this.label = label;
            DoubleBuffered = true;
            ResizeRedraw = true;
            // クリックでフォーカスを取ると、フォームもアクティブになってしまう
            SetStyle(ControlStyles.Selectable, false);
            Cursor = Cursors.Cross;
            Margin = new Padding(3);
        }

        PodPointer ToPointer(Point p) =>
            new(true, p.X / (double)Math.Max(Width - 1, 1), 1 - p.Y / (double)Math.Max(Height - 1, 1), screen);

        // 押しながら画面の外に出たときは、マウスがこの画面に捕まったままになる。実機と同じく範囲外の値をそのまま送る
        protected override void OnMouseMove(MouseEventArgs e)
        {
            base.OnMouseMove(e);
            pod.SetPointer(ToPointer(e.Location));
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            base.OnMouseLeave(e);
            if (pod.Pointer.Screen == screen) pod.SetPointer(pod.Pointer with { Valid = false });
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            if (e.Button != MouseButtons.Left) return;
            pod.SetPointer(ToPointer(e.Location));
            pod.Press();
        }

        protected override void OnMouseUp(MouseEventArgs e)
        {
            base.OnMouseUp(e);
            if (e.Button == MouseButtons.Left) pod.Release();
        }

        protected override void OnMouseCaptureChanged(EventArgs e)
        {
            base.OnMouseCaptureChanged(e);
            if (!Capture) pod.Release();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            var g = e.Graphics;
            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            g.Clear(Color.FromArgb(32, 36, 44));

            var pointer = pod.Pointer;
            var aimed = pointer.Valid && pointer.Screen == screen;
            var rumbling = DateTime.UtcNow < pod.RumbleUntil;
            var border = rumbling ? Color.OrangeRed : aimed ? Color.DodgerBlue : Color.DimGray;
            using (var pen = new Pen(border, rumbling || aimed ? 4 : 1))
                g.DrawRectangle(pen, 1, 1, Width - 3, Height - 3);

            TextRenderer.DrawText(g, label, Font, new Point(8, 6), Color.Gainsboro);

            if (!aimed) return;
            var x = (float)(pointer.X * (Width - 1));
            var y = (float)((1 - pointer.Y) * (Height - 1));
            var color = pod.Held ? Color.Red : Color.White;
            using (var pen = new Pen(color, 2))
            {
                g.DrawLine(pen, x - 12, y, x + 12, y);
                g.DrawLine(pen, x, y - 12, x, y + 12);
                g.DrawEllipse(pen, x - 7, y - 7, 14, 14);
            }
            TextRenderer.DrawText(g, $"x={pointer.X:F3} y={pointer.Y:F3}", Font, new Point(8, Height - Font.Height - 6), Color.Gainsboro);
        }
    }
}
