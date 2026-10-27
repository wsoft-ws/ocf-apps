using shuttle.Pods;

namespace shuttle.DebugViews;

/// <summary>
/// 各Wiiリモコンがどこを指していると認識されているか(aimで送る照準)と、IRカメラの生データを表示する。
/// </summary>
public sealed class AimDebugForm(Func<IReadOnlyList<PodStatus>> statuses) : PodDebugForm(statuses, "デバッグ: 照準")
{
    const float Aspect = 4f / 3f;   // IRカメラ(1024x768)の縦横比
    const int IrWidth = 1023;
    const int IrHeight = 767;

    protected override void DrawPod(Graphics g, Rectangle bounds, PodStatus status)
    {
        // 上2/3に照準、下1/3にIRカメラ
        var labelHeight = Font.Height + 4;
        var split = bounds.Top + bounds.Height * 2 / 3;
        var aimArea = Rectangle.FromLTRB(bounds.Left, bounds.Top + labelHeight, bounds.Right, split - labelHeight * 2 - 8);
        var irArea = Rectangle.FromLTRB(bounds.Left, split + labelHeight, bounds.Right, bounds.Bottom);

        var p = status.Pointer;
        TextRenderer.DrawText(g, $"照準 (screen: {p.Screen})  {SourceText(status.Aim)}", Font, new Point(bounds.Left, bounds.Top), SystemColors.WindowText);
        var aim = FitAspect(aimArea, Aspect);
        DrawFrame(g, aim);
        // 照準は左下原点(yが大きいほど上)なので反転して描く
        PointF ToView(PodPointer pointer) => new(
            aim.Left + (float)Math.Clamp(pointer.X, 0, 1) * aim.Width,
            aim.Top + (1 - (float)Math.Clamp(pointer.Y, 0, 1)) * aim.Height);
        if (status.Aim.RawIr.Valid)
        {
            // IRだけから求めた位置(補正前)
            var raw = ToView(status.Aim.RawIr);
            using var rawPen = new Pen(SystemColors.GrayText, 1.5f);
            g.DrawEllipse(rawPen, raw.X - 6, raw.Y - 6, 12, 12);
        }
        if (p.Valid)
        {
            var view = ToView(p);
            var (x, y) = (view.X, view.Y);
            using var pen = new Pen(Color.Crimson, 2);
            g.DrawEllipse(pen, x - 10, y - 10, 20, 20);
            g.DrawLine(pen, x - 16, y, x + 16, y);
            g.DrawLine(pen, x, y - 16, x, y + 16);
        }
        var aimText = p.Valid
            ? $"x={p.X:F3}  y={p.Y:F3}{(p.X is < 0 or > 1 || p.Y is < 0 or > 1 ? "  (範囲外)" : "")}"
            : "無効 (センサーバーが見えていない)";
        TextRenderer.DrawText(g, aimText, Font, new Point(aim.Left, aim.Bottom + 2), p.Valid ? SystemColors.WindowText : Color.Firebrick);
        var (gainX, gainY) = status.Aim.GyroGain;
        var gyroText = status.Aim.HasGyro ? $"ジャイロ: あり (係数 {gainX:F2}, {gainY:F2})" : "ジャイロ: なし";
        TextRenderer.DrawText(g, $"{gyroText}  ○=IRのみ", Font,
            new Rectangle(bounds.Left, aim.Bottom + 2 + Font.Height, bounds.Width, Font.Height), SystemColors.GrayText,
            TextFormatFlags.EndEllipsis | TextFormatFlags.SingleLine);

        TextRenderer.DrawText(g, $"IRカメラ(生データ) {status.IrDots.Count}点", Font, new Point(bounds.Left, split), SystemColors.WindowText);
        var ir = FitAspect(irArea, Aspect);
        DrawFrame(g, ir);
        foreach (var dot in status.IrDots)
        {
            var x = ir.Left + dot.X * ir.Width / (float)IrWidth;
            var y = ir.Top + dot.Y * ir.Height / (float)IrHeight;
            g.FillEllipse(Brushes.DarkOrange, x - 5, y - 5, 10, 10);
        }
    }

    static string SourceText(AimDetail aim) => aim.Source switch
    {
        AimSource.Ir => "[IR]",
        AimSource.IrWithMotion => "[IR+ジャイロ]",
        AimSource.Motion => "[センサーのみで保持中]",
        _ => "",
    };

    static void DrawFrame(Graphics g, Rectangle r)
    {
        g.FillRectangle(SystemBrushes.Control, r);
        using var grid = new Pen(SystemColors.ControlDark) { DashStyle = System.Drawing.Drawing2D.DashStyle.Dot };
        g.DrawLine(grid, r.Left + r.Width / 2, r.Top, r.Left + r.Width / 2, r.Bottom);
        g.DrawLine(grid, r.Left, r.Top + r.Height / 2, r.Right, r.Top + r.Height / 2);
        g.DrawRectangle(SystemPens.ControlDark, r);
    }
}
