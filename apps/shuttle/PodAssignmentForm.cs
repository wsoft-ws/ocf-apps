using shuttle.Pods;

namespace shuttle;

/// <summary>
/// デバイス(WiiリモコンのMACアドレスか仮想デバイス)とPodIDの対応を設定する画面。
/// 保存した対応はPodAssignments.FilePathに書き、すぐにWiimoteHubへ反映する(次回起動時も使う)。
/// </summary>
public sealed class PodAssignmentForm : Form
{
    const string DeviceColumn = "Device";
    const string PodIdColumn = "PodId";
    const string CenterOnlyColumn = "CenterOnly";
    const string RumbleThresholdColumn = "RumbleThreshold";
    const string StateColumn = "State";
    const string CurrentColumn = "Current";
    const string BatteryColumn = "Battery";
    // これより少なければ電池の表示を赤くする(約20%)
    const byte LowBattery = 51;

    readonly WiimoteHub wiimotes;
    readonly System.Windows.Forms.Timer timer = new() { Interval = 500 };
    readonly DataGridView grid = new()
    {
        Dock = DockStyle.Fill,
        AllowUserToResizeRows = false,
        RowHeadersVisible = false,
        SelectionMode = DataGridViewSelectionMode.FullRowSelect,
        MultiSelect = false,
        AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill,
    };

    public PodAssignmentForm(WiimoteHub wiimotes)
    {
        this.wiimotes = wiimotes;

        Text = "Podの割り当て";
        ClientSize = new Size(760, 400);
        MinimumSize = new Size(600, 300);
        BuildLayout();

        foreach (var a in PodAssignments.Load())
            grid.Rows.Add(a.Device, a.PodId.ToString(), a.CenterOnly, a.RumbleSuppressThreshold.ToString());
        RefreshDevices();
        timer.Tick += (_, _) => RefreshDevices();
        timer.Start();
    }

    void BuildLayout()
    {
        var root = new TableLayoutPanel { Dock = DockStyle.Fill, RowCount = 3, Padding = new Padding(8) };
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        root.Controls.Add(new Label
        {
            Text = "WiiリモコンのMACアドレスか仮想デバイスごとにPodIDを決める。PodIDが空の行は使わない。\n"
                + "1つも割り当てがなければ、検出順にPOD_IDSを割り当てる。検出したリモコンは自動で行に追加される。\n"
                + "仮想デバイスはWiiリモコンの代わりにマウスで操作する。割り当てると操作画面が開く。\n"
                + "「中央のみ」にしたWiiリモコンは左右の画面へ移らず、常に中央を狙っているものとして扱う。\n"
                + "「振動しきい値」はshotの振動で照準がわずかに動いてしまうのを無視する量(画面の0~1)。0で無効。",
            AutoSize = true,
            ForeColor = SystemColors.GrayText,
            Margin = new Padding(3, 3, 3, 8),
        }, 0, 0);

        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = DeviceColumn, HeaderText = "MACアドレス / 仮想デバイス", FillWeight = 140 });
        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = PodIdColumn, HeaderText = "PodID", FillWeight = 60 });
        grid.Columns.Add(new DataGridViewCheckBoxColumn { Name = CenterOnlyColumn, HeaderText = "中央のみ", FillWeight = 60 });
        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = RumbleThresholdColumn, HeaderText = "振動しきい値", FillWeight = 60 });
        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = StateColumn, HeaderText = "状態", ReadOnly = true, FillWeight = 120 });
        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = CurrentColumn, HeaderText = "今のPod", ReadOnly = true, FillWeight = 60 });
        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = BatteryColumn, HeaderText = "電池", ReadOnly = true, FillWeight = 50 });
        root.Controls.Add(grid, 0, 1);

        var identify = new Button { Text = "振動させる", AutoSize = true };
        var rescan = new Button { Text = "再検出", AutoSize = true };
        var addVirtual = new Button { Text = "仮想デバイスを追加", AutoSize = true };
        var save = new Button { Text = "保存して適用", AutoSize = true };
        var close = new Button { Text = "閉じる", AutoSize = true };
        identify.Click += (_, _) => Identify();
        rescan.Click += (_, _) => wiimotes.Rescan();
        addVirtual.Click += (_, _) => AddVirtual();
        save.Click += (_, _) => Save();
        close.Click += (_, _) => Close();
        var buttons = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill, WrapContents = false };
        buttons.Controls.AddRange([identify, rescan, addVirtual, new Label { Width = 24 }, save, close]);
        root.Controls.Add(buttons, 0, 2);

        Controls.Add(root);
    }

    List<DataGridViewRow> Rows() => grid.Rows.Cast<DataGridViewRow>().Where(r => !r.IsNewRow).ToList();

    static string? DeviceOf(DataGridViewRow row) => PodAssignments.NormalizeDevice(row.Cells[DeviceColumn].Value?.ToString());

    // 検出したリモコンの状態を表に反映する。まだ行がなければ追加する(編集中の値は変えない)
    void RefreshDevices()
    {
        var devices = wiimotes.Devices.Where(d => d.Device is not null).ToDictionary(d => d.Device!);
        var rows = Rows();
        foreach (var device in devices.Keys)
        {
            if (!rows.Exists(r => DeviceOf(r) == device))
                rows.Add(grid.Rows[grid.Rows.Add(device, "", false, "0.01")]);
        }

        foreach (var row in rows)
        {
            var id = DeviceOf(row);
            var device = id is null ? null : devices.GetValueOrDefault(id);
            row.Cells[StateColumn].Value = (id, device) switch
            {
                (null, _) => "MACアドレスが不正",
                (_, { Type: "仮想" }) => "仮想デバイス (操作画面で操作)",
                (_, { } d) => $"接続中 ({d.Type})",
                _ when PodAssignments.IsVirtual(id) => "仮想デバイス (PodIDを入れて保存すると使える)",
                _ => "未検出",
            };
            row.Cells[CurrentColumn].Value = device?.PodId?.ToString() ?? "";
            // 30秒ごとに問い合わせている。デバッグ画面と同じく0~255を%にする
            row.Cells[BatteryColumn].Value = device is null || device.Type == "仮想" ? "" : $"{device.Battery * 100 / 255}%";
            row.Cells[BatteryColumn].Style.ForeColor = device is { Battery: < LowBattery } ? Color.Firebrick : SystemColors.ControlText;
        }
    }

    // 使われていない番号の仮想デバイスの行を足し、PodIDを入力できるようにする
    void AddVirtual()
    {
        var device = PodAssignments.NextVirtual(Rows().Select(DeviceOf).OfType<string>());
        var index = grid.Rows.Add(device, "", false, "0.01");
        grid.CurrentCell = grid.Rows[index].Cells[PodIdColumn];
        grid.BeginEdit(true);
    }

    void Identify()
    {
        if (grid.CurrentRow is not { IsNewRow: false } row) return;
        if (DeviceOf(row) is { } device) wiimotes.Identify(device);
    }

    void Save()
    {
        grid.EndEdit();
        var assignments = new List<PodAssignment>();
        var errors = new List<string>();
        foreach (var row in Rows())
        {
            var deviceText = row.Cells[DeviceColumn].Value?.ToString()?.Trim() ?? "";
            var podText = row.Cells[PodIdColumn].Value?.ToString()?.Trim() ?? "";
            if (deviceText == "" && podText == "") continue;
            if (PodAssignments.NormalizeDevice(deviceText) is not { } device)
            {
                errors.Add($"{row.Index + 1}行目: MACアドレスか virtual-N を入力してください ({deviceText})");
                continue;
            }
            if (podText == "") continue;
            if (!long.TryParse(podText, out var podId) || podId <= 0)
            {
                errors.Add($"{row.Index + 1}行目: PodIDは1以上の整数にしてください ({podText})");
                continue;
            }
            var centerOnly = row.Cells[CenterOnlyColumn].Value is true;
            var thresholdText = row.Cells[RumbleThresholdColumn].Value?.ToString()?.Trim() ?? "";
            if (!double.TryParse(thresholdText, out var threshold) || threshold < 0)
            {
                errors.Add($"{row.Index + 1}行目: 振動しきい値は0以上の数値にしてください ({thresholdText})");
                continue;
            }
            assignments.Add(new PodAssignment(device, podId, centerOnly, threshold));
        }
        errors.AddRange(assignments.GroupBy(a => a.Device).Where(g => g.Count() > 1).Select(g => $"デバイスが重複しています: {g.Key}"));
        errors.AddRange(assignments.GroupBy(a => a.PodId).Where(g => g.Count() > 1).Select(g => $"PodIDが重複しています: {g.Key}"));
        if (errors.Count > 0)
        {
            MessageBox.Show(this, string.Join(Environment.NewLine, errors), Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        try
        {
            PodAssignments.Save(assignments);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            Log.Error($"Podの割り当てを保存できませんでした: {PodAssignments.FilePath}", ex);
            MessageBox.Show(this, $"保存できませんでした: {ex.Message}", Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        wiimotes.SetAssignments(assignments);
        Log.Info($"Podの割り当てを保存しました ({assignments.Count}件): {PodAssignments.FilePath}");
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        timer.Dispose();
        base.OnFormClosed(e);
    }
}
