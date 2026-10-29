using shuttle.Emulation;
using shuttle.Protocol;
using shuttle.Session;

namespace shuttle.DebugViews;

/// <summary>
/// mantleとUnityをエミュレートして、セッションのステップ(待機→準備→ゲーム中→終了)を手で進めるデバッグ画面。
/// 本物のUnityがなくてもセッションを始めてsession_ready等を送れ、mantleがなくても予約の構成を自由に決められる。
/// </summary>
public sealed class EmulatorForm : Form
{
    const int MaxLogLines = 500;

    readonly SessionManager session;
    readonly MantleEmulator mantle;
    readonly UnityEmulator unity;
    readonly Dictionary<long, AimMessage> latestAims = [];
    readonly System.Windows.Forms.Timer timer = new() { Interval = 100 };

    readonly Label stateLabel = new() { AutoSize = true, Font = new Font(DefaultFont.FontFamily, 11f, FontStyle.Bold) };
    readonly CheckBox mantleEnabled = new() { Text = "mantleをエミュレートする", AutoSize = true };
    readonly CheckBox mantleFail = new() { Text = "エラーを返す(500)", AutoSize = true };
    readonly DataGridView podsGrid = new()
    {
        Dock = DockStyle.Fill,
        AllowUserToResizeRows = false,
        RowHeadersVisible = false,
        AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill,
    };
    readonly NumericUpDown sidInput = new() { Minimum = 0, Maximum = 1_000_000_000, Value = 1, Width = 100 };
    readonly CheckBox readySuccess = new() { Text = "success", Checked = true, AutoSize = true };
    readonly ComboBox endReason = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 110 };
    readonly NumericUpDown elementarioPod = new() { Minimum = 0, Maximum = 1_000_000_000, Width = 70 };
    readonly NumericUpDown elementarioWarhead = new() { Minimum = 0, Maximum = short.MaxValue, Width = 60 };
    readonly Label aimLabel = new() { AutoSize = true, Font = new Font("Consolas", 9f) };
    readonly TextBox logBox = new()
    {
        Dock = DockStyle.Fill,
        Multiline = true,
        ReadOnly = true,
        ScrollBars = ScrollBars.Both,
        WordWrap = false,
        Font = new Font("Consolas", 9f),
    };

    public EmulatorForm(SessionManager session, MantleEmulator mantle, UnityEmulator unity)
    {
        this.session = session;
        this.mantle = mantle;
        this.unity = unity;

        Text = "デバッグ: エミュレーター";
        ClientSize = new Size(1000, 720);
        MinimumSize = new Size(760, 520);
        BuildLayout();
        LoadPods();

        mantle.Handled += OnMantleHandled;
        unity.Message += OnUnityMessage;
        unity.Aimed += OnAimed;
        timer.Tick += (_, _) => RefreshState();
        timer.Start();
        RefreshState();
    }

    void BuildLayout()
    {
        var root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 3, Padding = new Padding(8) };
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 45));
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 55));
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        root.RowStyles.Add(new RowStyle(SizeType.Absolute, 260));
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));

        // 今のステップ
        var reset = new Button { Text = "リセット(待機に戻す)", AutoSize = true };
        reset.Click += (_, _) => session.Reset();
        var stateRow = new FlowLayoutPanel { Dock = DockStyle.Fill, AutoSize = true, WrapContents = false };
        stateRow.Controls.AddRange([new Label { Text = "今のステップ:", AutoSize = true, Margin = new Padding(3, 8, 3, 3) }, stateLabel, reset]);
        stateLabel.Margin = new Padding(3, 6, 24, 3);
        root.Controls.Add(stateRow, 0, 0);
        root.SetColumnSpan(stateRow, 2);

        // mantle
        var mantleBox = new GroupBox { Text = "mantle", Dock = DockStyle.Fill };
        var mantleLayout = new TableLayoutPanel { Dock = DockStyle.Fill, RowCount = 3 };
        mantleLayout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        mantleLayout.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        mantleLayout.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        var mantleOptions = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill };
        mantleOptions.Controls.AddRange([mantleEnabled, mantleFail]);
        mantleLayout.Controls.Add(mantleOptions, 0, 0);
        mantleLayout.Controls.Add(new Label
        {
            Text = "予約の参加者(どのsidを問い合わせてもこの構成を返す)。弾頭IDが空のPodはユーザー未登録",
            Dock = DockStyle.Fill,
            Height = Font.Height * 2 + 6,
            ForeColor = SystemColors.GrayText,
        }, 0, 1);
        podsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "PodId", HeaderText = "PodID" });
        podsGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "Warhead", HeaderText = "特殊弾頭ID" });
        mantleLayout.Controls.Add(podsGrid, 0, 2);
        mantleBox.Controls.Add(mantleLayout);
        root.Controls.Add(mantleBox, 0, 1);

        mantleEnabled.CheckedChanged += (_, _) => mantle.Enabled = mantleEnabled.Checked;
        mantleFail.CheckedChanged += (_, _) => mantle.Fail = mantleFail.Checked;
        podsGrid.CellEndEdit += (_, _) => ApplyPods();
        podsGrid.UserDeletedRow += (_, _) => ApplyPods();

        // Unity
        var unityBox = new GroupBox { Text = "Unity", Dock = DockStyle.Fill };
        var unityLayout = new FlowLayoutPanel { Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, WrapContents = false };
        var start = new Button { Text = "セッション開始", AutoSize = true };
        var ready = new Button { Text = "session_ready", AutoSize = true };
        var end = new Button { Text = "session_end", AutoSize = true };
        var elementario = new Button { Text = "elementario", AutoSize = true };
        elementario.Click += async (_, _) =>
            await unity.ElementarioAsync((long)sidInput.Value, (long)elementarioPod.Value, (int)elementarioWarhead.Value);
        endReason.Items.AddRange(["completed", "error"]);
        endReason.SelectedIndex = 0;
        start.Click += async (_, _) => await session.StartAsync((long)sidInput.Value, unity);
        ready.Click += async (_, _) => await unity.ReadyAsync((long)sidInput.Value, readySuccess.Checked);
        end.Click += async (_, _) => await unity.EndAsync((long)sidInput.Value, (string)endReason.SelectedItem!, session.State.PodIds);
        unityLayout.Controls.AddRange(
        [
            Row(new Label { Text = "sid", AutoSize = true, Margin = new Padding(3, 6, 3, 3) }, sidInput),
            Row(start, new Label { Text = "→ shuttleがmantleに問い合わせてエミュレーターにsession_prepareを送る", AutoSize = true, ForeColor = SystemColors.GrayText, Margin = new Padding(3, 8, 3, 3) }),
            Row(ready, readySuccess, new Label { Text = "(successならmantleをplayingにする)", AutoSize = true, ForeColor = SystemColors.GrayText, Margin = new Padding(3, 8, 3, 3) }),
            Row(elementario, Caption("pod"), elementarioPod, Caption("弾頭"), elementarioWarhead,
                new Label { Text = "(返信なし。以降のshotの弾頭が変わる)", AutoSize = true, ForeColor = SystemColors.GrayText, Margin = new Padding(3, 8, 3, 3) }),
            Row(end, endReason, new Label { Text = "(shotsFiredは受け取ったshotの数)", AutoSize = true, ForeColor = SystemColors.GrayText, Margin = new Padding(3, 8, 3, 3) }),
            new Label { Text = "受け取った最新のaim:", AutoSize = true, Margin = new Padding(3, 12, 3, 3) },
            aimLabel,
        ]);
        unityBox.Controls.Add(unityLayout);
        root.Controls.Add(unityBox, 1, 1);

        // ログ
        var logBoxGroup = new GroupBox { Text = "やりとり", Dock = DockStyle.Fill };
        logBoxGroup.Controls.Add(logBox);
        root.Controls.Add(logBoxGroup, 0, 2);
        root.SetColumnSpan(logBoxGroup, 2);

        Controls.Add(root);
    }

    static Label Caption(string text) => new() { Text = text, AutoSize = true, Margin = new Padding(6, 8, 0, 3) };

    static FlowLayoutPanel Row(params Control[] controls)
    {
        var row = new FlowLayoutPanel { AutoSize = true, WrapContents = false };
        row.Controls.AddRange(controls);
        return row;
    }

    void LoadPods()
    {
        mantleEnabled.Checked = mantle.Enabled;
        mantleFail.Checked = mantle.Fail;
        podsGrid.Rows.Clear();
        foreach (var pod in mantle.Pods) podsGrid.Rows.Add(pod.PodId.ToString(), pod.Warhead?.ToString() ?? "");
    }

    // 表の内容をエミュレーターに反映する。数値でない行は無視する
    void ApplyPods()
    {
        var pods = new List<EmulatedPod>();
        foreach (DataGridViewRow row in podsGrid.Rows)
        {
            if (row.IsNewRow || !long.TryParse(row.Cells["PodId"].Value?.ToString(), out var podId)) continue;
            short? warhead = short.TryParse(row.Cells["Warhead"].Value?.ToString(), out var w) ? w : null;
            pods.Add(new EmulatedPod(podId, warhead));
        }
        mantle.Pods = pods;
    }

    void RefreshState()
    {
        var (phase, sid, _, warheads) = session.State;
        var pods = string.Join(", ", warheads.OrderBy(p => p.Key).Select(p => $"{p.Key}(弾頭{p.Value})"));
        stateLabel.Text = phase switch
        {
            SessionPhase.Idle => "待機中 (セッション開始待ち)",
            SessionPhase.Preparing => $"準備中 sid={sid} (session_ready待ち)  pods=[{pods}]",
            SessionPhase.Playing => $"ゲーム中 sid={sid}  pods=[{pods}]",
            _ => phase.ToString(),
        };
        stateLabel.ForeColor = phase == SessionPhase.Playing ? Color.SeaGreen : SystemColors.ControlText;

        lock (latestAims)
        {
            aimLabel.Text = latestAims.Count == 0
                ? "(なし。ゲーム中にWiiリモコンを動かすと届く)"
                : string.Join(Environment.NewLine, latestAims.Values.OrderBy(a => a.PodId).Select(a =>
                    $"pod {a.PodId}: seq={a.Seq} valid={a.Valid} screen={a.Screen} x={a.X:F3} y={a.Y:F3}"));
        }
    }

    void OnAimed(long podId, AimMessage aim)
    {
        lock (latestAims) latestAims[podId] = aim;
    }

    void OnMantleHandled(string line) => AppendLog("mantle", line);

    void OnUnityMessage(string direction, string json) => AppendLog(direction, json);

    // 任意のスレッドから呼ばれるのでUIスレッドに移す
    void AppendLog(string source, string text)
    {
        if (!IsHandleCreated || IsDisposed) return;
        var line = $"{DateTime.Now:HH:mm:ss.fff} [{source}] {text}";
        BeginInvoke(() =>
        {
            if (logBox.Lines.Length > MaxLogLines) logBox.Clear();
            logBox.AppendText(line + Environment.NewLine);
        });
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        mantle.Handled -= OnMantleHandled;
        unity.Message -= OnUnityMessage;
        unity.Aimed -= OnAimed;
        timer.Dispose();
        base.OnFormClosed(e);
    }
}
