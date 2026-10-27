using shuttle.Pods;

namespace shuttle.DebugViews;

/// <summary>
/// Podごとのマスを横に並べ、WiimoteHubの最新状態を一定間隔で描き直すデバッグ画面の共通部分。
/// </summary>
public abstract class PodDebugForm : Form
{
    const int CellPadding = 12;

    readonly Func<IReadOnlyList<PodStatus>> statuses;
    readonly System.Windows.Forms.Timer timer = new() { Interval = 33 };

    /// <param name="statuses">表示する状態の取得元。実機ではWiimoteHub.Statuses</param>
    protected PodDebugForm(Func<IReadOnlyList<PodStatus>> statuses, string title)
    {
        this.statuses = statuses;
        Text = title;
        ClientSize = new Size(960, 540);
        MinimumSize = new Size(480, 360);
        BackColor = SystemColors.Window;
        DoubleBuffered = true;
        ResizeRedraw = true;
        timer.Tick += (_, _) => Invalidate();
        timer.Start();
    }

    /// <summary>ヘッダーより下の領域にPodの状態を描く</summary>
    protected abstract void DrawPod(Graphics g, Rectangle bounds, PodStatus status);

    /// <summary>trueならPodを縦に(1Podを1行に)並べる。横長の表示をする画面で使う</summary>
    protected virtual bool CellsAsRows => false;

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        var g = e.Graphics;
        g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;

        var statuses = this.statuses();
        if (statuses.Count == 0)
        {
            TextRenderer.DrawText(g, "Wiiリモコンが見つかりません(起動時にペアリング済みのものだけを検出します)",
                Font, ClientRectangle, SystemColors.GrayText, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
            return;
        }

        var cellWidth = CellsAsRows ? ClientSize.Width : ClientSize.Width / statuses.Count;
        var cellHeight = CellsAsRows ? ClientSize.Height / statuses.Count : ClientSize.Height;
        for (var i = 0; i < statuses.Count; i++)
        {
            var cell = CellsAsRows
                ? new Rectangle(0, i * cellHeight, cellWidth, cellHeight)
                : new Rectangle(i * cellWidth, 0, cellWidth, cellHeight);
            if (i > 0 && CellsAsRows) g.DrawLine(SystemPens.ControlLight, 0, cell.Top, ClientSize.Width, cell.Top);
            if (i > 0 && !CellsAsRows) g.DrawLine(SystemPens.ControlLight, cell.Left, 0, cell.Left, ClientSize.Height);
            cell.Inflate(-CellPadding, -CellPadding);

            var headerHeight = DrawHeader(g, cell, statuses[i]);
            DrawPod(g, Rectangle.FromLTRB(cell.Left, cell.Top + headerHeight, cell.Right, cell.Bottom), statuses[i]);
        }
    }

    // 「Pod 14 接続中」と、デバイス・電池残量の2行を描き、使った高さを返す
    int DrawHeader(Graphics g, Rectangle cell, PodStatus status)
    {
        using var bold = new Font(Font.FontFamily, Font.Size * 1.4f, FontStyle.Bold);
        var titleHeight = TextRenderer.MeasureText("Pod", bold).Height;
        TextRenderer.DrawText(g, $"Pod {status.PodId}", bold, new Point(cell.Left, cell.Top), SystemColors.WindowText);

        var stateText = status.Connected ? "● 接続中" : "● 切断";
        var stateColor = status.Connected ? Color.SeaGreen : Color.Firebrick;
        var stateSize = TextRenderer.MeasureText(stateText, Font);
        TextRenderer.DrawText(g, stateText, Font, new Point(cell.Right - stateSize.Width, cell.Top + (titleHeight - stateSize.Height) / 2), stateColor);

        var detail = new Rectangle(cell.Left, cell.Top + titleHeight, cell.Width, Font.Height);
        TextRenderer.DrawText(g, $"電池 {status.Battery * 100 / 255}%  {status.Device}", Font, detail, SystemColors.GrayText,
            TextFormatFlags.EndEllipsis | TextFormatFlags.SingleLine);

        return titleHeight + Font.Height + 8;
    }

    /// <summary>boundsの中央に、指定した縦横比で収まる最大の矩形を返す</summary>
    protected static Rectangle FitAspect(Rectangle bounds, float aspect)
    {
        var width = Math.Min(bounds.Width, (int)(bounds.Height * aspect));
        var height = (int)(width / aspect);
        return new Rectangle(bounds.Left + (bounds.Width - width) / 2, bounds.Top + (bounds.Height - height) / 2, width, height);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) timer.Dispose();
        base.Dispose(disposing);
    }
}
