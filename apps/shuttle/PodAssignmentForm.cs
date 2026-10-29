using shuttle.Pods;

namespace shuttle;

/// <summary>
/// WiiリモコンのMACアドレスとPodIDの対応を設定する画面。
/// 保存した対応はPodAssignments.FilePathに書き、すぐにWiimoteHubへ反映する(次回起動時も使う)。
/// </summary>
public sealed class PodAssignmentForm : Form
{
    const string MacColumn = "Mac";
    const string PodIdColumn = "PodId";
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
        ClientSize = new Size(720, 400);
        MinimumSize = new Size(560, 300);
        BuildLayout();

        foreach (var a in PodAssignments.Load()) grid.Rows.Add(a.Mac, a.PodId.ToString());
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
            Text = "WiiリモコンのMACアドレスごとにPodIDを決める。PodIDが空の行は使わない。\n"
                + "1つも割り当てがなければ、検出順にPOD_IDSを割り当てる。検出したリモコンは自動で行に追加される。",
            AutoSize = true,
            ForeColor = SystemColors.GrayText,
            Margin = new Padding(3, 3, 3, 8),
        }, 0, 0);

        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = MacColumn, HeaderText = "MACアドレス", FillWeight = 140 });
        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = PodIdColumn, HeaderText = "PodID", FillWeight = 60 });
        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = StateColumn, HeaderText = "状態", ReadOnly = true, FillWeight = 120 });
        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = CurrentColumn, HeaderText = "今のPod", ReadOnly = true, FillWeight = 60 });
        grid.Columns.Add(new DataGridViewTextBoxColumn { Name = BatteryColumn, HeaderText = "電池", ReadOnly = true, FillWeight = 50 });
        root.Controls.Add(grid, 0, 1);

        var identify = new Button { Text = "振動させる", AutoSize = true };
        var rescan = new Button { Text = "再検出", AutoSize = true };
        var save = new Button { Text = "保存して適用", AutoSize = true };
        var close = new Button { Text = "閉じる", AutoSize = true };
        identify.Click += (_, _) => Identify();
        rescan.Click += (_, _) => wiimotes.Rescan();
        save.Click += (_, _) => Save();
        close.Click += (_, _) => Close();
        var buttons = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill, WrapContents = false };
        buttons.Controls.AddRange([identify, rescan, new Label { Width = 24 }, save, close]);
        root.Controls.Add(buttons, 0, 2);

        Controls.Add(root);
    }

    // 検出したリモコンの状態を表に反映する。まだ行がなければ追加する(編集中の値は変えない)
    void RefreshDevices()
    {
        var devices = wiimotes.Devices.Where(d => d.Mac is not null).ToDictionary(d => d.Mac!);
        var rows = grid.Rows.Cast<DataGridViewRow>().Where(r => !r.IsNewRow).ToList();
        foreach (var mac in devices.Keys)
        {
            if (!rows.Exists(r => PodAssignments.NormalizeMac(r.Cells[MacColumn].Value?.ToString()) == mac))
                rows.Add(grid.Rows[grid.Rows.Add(mac, "")]);
        }

        foreach (var row in rows)
        {
            var mac = PodAssignments.NormalizeMac(row.Cells[MacColumn].Value?.ToString());
            var device = mac is null ? null : devices.GetValueOrDefault(mac);
            row.Cells[StateColumn].Value = mac is null ? "MACアドレスが不正" : device is null ? "未検出" : $"接続中 ({device.Type})";
            row.Cells[CurrentColumn].Value = device?.PodId?.ToString() ?? "";
            // 30秒ごとに問い合わせている。デバッグ画面と同じく0~255を%にする
            row.Cells[BatteryColumn].Value = device is null ? "" : $"{device.Battery * 100 / 255}%";
            row.Cells[BatteryColumn].Style.ForeColor = device is { Battery: < LowBattery } ? Color.Firebrick : SystemColors.ControlText;
        }
    }

    void Identify()
    {
        if (grid.CurrentRow is not { IsNewRow: false } row) return;
        if (PodAssignments.NormalizeMac(row.Cells[MacColumn].Value?.ToString()) is { } mac) wiimotes.Identify(mac);
    }

    void Save()
    {
        grid.EndEdit();
        var assignments = new List<PodAssignment>();
        var errors = new List<string>();
        foreach (DataGridViewRow row in grid.Rows)
        {
            if (row.IsNewRow) continue;
            var macText = row.Cells[MacColumn].Value?.ToString()?.Trim() ?? "";
            var podText = row.Cells[PodIdColumn].Value?.ToString()?.Trim() ?? "";
            if (macText == "" && podText == "") continue;
            if (PodAssignments.NormalizeMac(macText) is not { } mac)
            {
                errors.Add($"{row.Index + 1}行目: MACアドレスが不正です ({macText})");
                continue;
            }
            if (podText == "") continue;
            if (!long.TryParse(podText, out var podId) || podId <= 0)
            {
                errors.Add($"{row.Index + 1}行目: PodIDは1以上の整数にしてください ({podText})");
                continue;
            }
            assignments.Add(new PodAssignment(mac, podId));
        }
        errors.AddRange(assignments.GroupBy(a => a.Mac).Where(g => g.Count() > 1).Select(g => $"MACアドレスが重複しています: {g.Key}"));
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
