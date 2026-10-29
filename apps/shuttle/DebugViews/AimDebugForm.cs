using System.Drawing.Drawing2D;
using shuttle.Pods;

namespace shuttle.DebugViews;

/// <summary>
/// 各Wiiリモコンがどの画面のどこを指していると認識されているかを表示する。
/// 1Podを1行にし、上から見た向き・3画面(左側面・中央・右側面)・IRカメラの生データを並べる。
/// </summary>
public sealed class AimDebugForm : PodDebugForm
{
    const float Aspect = 4f / 3f;   // 画面・IRカメラ(1024x768)の縦横比
    const int IrWidth = 1023;
    const int IrHeight = 767;
    const int Gap = 12;

    static readonly (ScreenSide Side, string Label)[] Screens =
    [
        (ScreenSide.Left, "左側面"),
        (ScreenSide.Center, "中央"),
        (ScreenSide.Right, "右側面"),
    ];

    public AimDebugForm(Func<IReadOnlyList<PodStatus>> statuses) : base(statuses, "デバッグ: 照準")
    {
        ClientSize = new Size(1280, 800);
        MinimumSize = new Size(720, 480);
    }

    protected override bool CellsAsRows => true;

    protected override void DrawPod(Graphics g, Rectangle bounds, PodStatus status)
    {
        var p = status.Pointer;
        var aimDetail = status.Aim;
        var lineHeight = Font.Height + 4;

        // 1行目: 照準の出どころと向き、ジャイロ
        var (gainX, gainY) = aimDetail.GyroGain;
        var gyroText = aimDetail.Gyro switch
        {
            GyroState.Active => $"ジャイロ: 使用中 (左右 {aimDetail.YawRate:+0.0;-0.0;0.0}°/s  係数 {gainX:F2}, {gainY:F2})",
            GyroState.Calibrating => "ジャイロ: 校正待ち (リモコンを少し静止させてください。それまでは中央とみなす)",
            _ => "ジャイロ: なし (常に中央とみなす)",
        };
        DrawLine(g, $"{SourceText(aimDetail)}  向き {aimDetail.Heading:+0.0;-0.0;0.0}°  {gyroText}  ○=IRのみ",
            new Rectangle(bounds.Left, bounds.Top, bounds.Width, Font.Height), SystemColors.WindowText);

        // 最終行: 照準の値
        var aimText = p.Valid
            ? $"screen: {p.Screen}  x={p.X:F3}  y={p.Y:F3}{(p.X is < 0 or > 1 || p.Y is < 0 or > 1 ? "  (範囲外)" : "")}"
            : "無効 (センサーバーが見えていない)";
        DrawLine(g, aimText, new Rectangle(bounds.Left, bounds.Bottom - Font.Height, bounds.Width, Font.Height),
            p.Valid ? SystemColors.WindowText : Color.Firebrick);

        // 中段: [コンパス] [左側面][中央][右側面] [IRカメラ]。各枠の上にラベルを置く
        var area = Rectangle.FromLTRB(bounds.Left, bounds.Top + lineHeight, bounds.Right, bounds.Bottom - lineHeight);
        var frameHeight = area.Height - lineHeight;
        // 横幅の内訳: コンパス(高さと同じ) + 画面4:3 x3 + IRカメラ(画面の0.6倍) + 隙間
        var unitWidth = 1 + 3 * Aspect + 0.6f * Aspect;
        frameHeight = (int)Math.Min(frameHeight, (area.Width - Gap * 5) / unitWidth);
        if (frameHeight <= 0) return;
        var screenWidth = (int)(frameHeight * Aspect);
        var top = area.Top + lineHeight;
        var left = area.Left;

        DrawCompass(g, new Rectangle(left, top, frameHeight, frameHeight), aimDetail);
        left += frameHeight + Gap * 2;

        foreach (var (side, label) in Screens)
        {
            var frame = new Rectangle(left, top, screenWidth, frameHeight);
            var active = side == aimDetail.Screen;
            TextRenderer.DrawText(g, label, Font, new Point(frame.Left, area.Top), active ? Color.DodgerBlue : SystemColors.GrayText);
            DrawFrame(g, frame, active);
            if (active) DrawPointers(g, frame, status);
            left += screenWidth + Gap / 2;
        }
        left += Gap * 2;

        var irFrame = new Rectangle(left, top, (int)(screenWidth * 0.6f), (int)(frameHeight * 0.6f));
        TextRenderer.DrawText(g, $"IRカメラ {status.IrDots.Count}点", Font, new Point(irFrame.Left, area.Top), SystemColors.WindowText);
        DrawFrame(g, irFrame, active: false);
        foreach (var dot in status.IrDots)
        {
            var x = irFrame.Left + dot.X * irFrame.Width / (float)IrWidth;
            var y = irFrame.Top + dot.Y * irFrame.Height / (float)IrHeight;
            g.FillEllipse(Brushes.DarkOrange, x - 4, y - 4, 8, 8);
        }
    }

    // 狙っている画面の中に、照準(赤の十字)とIRだけから求めた位置(灰色の丸)を描く
    static void DrawPointers(Graphics g, Rectangle frame, PodStatus status)
    {
        // 照準は左下原点(yが大きいほど上)なので反転して描く
        PointF ToView(PodPointer pointer) => new(
            frame.Left + (float)Math.Clamp(pointer.X, 0, 1) * frame.Width,
            frame.Top + (1 - (float)Math.Clamp(pointer.Y, 0, 1)) * frame.Height);

        if (status.Aim.RawIr.Valid)
        {
            var raw = ToView(status.Aim.RawIr);
            using var rawPen = new Pen(SystemColors.GrayText, 1.5f);
            g.DrawEllipse(rawPen, raw.X - 6, raw.Y - 6, 12, 12);
        }
        if (status.Pointer.Valid)
        {
            var view = ToView(status.Pointer);
            using var pen = new Pen(Color.Crimson, 2);
            g.DrawEllipse(pen, view.X - 10, view.Y - 10, 20, 20);
            g.DrawLine(pen, view.X - 16, view.Y, view.X + 16, view.Y);
            g.DrawLine(pen, view.X, view.Y - 16, view.X, view.Y + 16);
        }
    }

    // 上から見た図。中心がプレイヤーで、上が中央の画面、左右が側面の画面。線がリモコンの向き
    static void DrawCompass(Graphics g, Rectangle r, AimDetail aim)
    {
        var cx = r.Left + r.Width / 2f;
        var cy = r.Top + r.Height / 2f;
        var radius = r.Width / 2f - 4;
        g.FillEllipse(SystemBrushes.Control, r.Left + 2, r.Top + 2, r.Width - 4, r.Height - 4);

        foreach (var (side, _) in Screens)
        {
            // 画面は中心から見てその方向に置かれた線分として描く
            var angle = (int)side * Math.PI / 2;
            var (dx, dy) = ((float)Math.Sin(angle), -(float)Math.Cos(angle));
            var mid = new PointF(cx + dx * radius * 0.85f, cy + dy * radius * 0.85f);
            var half = radius * 0.45f;
            using var pen = new Pen(side == aim.Screen ? Color.DodgerBlue : SystemColors.ControlDark, side == aim.Screen ? 5 : 3);
            g.DrawLine(pen, mid.X - dy * half, mid.Y + dx * half, mid.X + dy * half, mid.Y - dx * half);
        }

        var heading = aim.Heading * Math.PI / 180;
        var active = aim.Gyro == GyroState.Active;
        using (var pen = new Pen(active ? Color.Crimson : SystemColors.GrayText, 2) { EndCap = LineCap.ArrowAnchor })
        {
            if (!active) pen.DashStyle = DashStyle.Dash;
            g.DrawLine(pen, cx, cy, cx + (float)Math.Sin(heading) * radius * 0.7f, cy - (float)Math.Cos(heading) * radius * 0.7f);
        }
        g.FillEllipse(SystemBrushes.ControlText, cx - 4, cy - 4, 8, 8);
    }

    void DrawLine(Graphics g, string text, Rectangle r, Color color) =>
        TextRenderer.DrawText(g, text, Font, r, color, TextFormatFlags.EndEllipsis | TextFormatFlags.SingleLine);

    static string SourceText(AimDetail aim) => aim.Source switch
    {
        AimSource.Ir => "[IR]",
        AimSource.IrWithMotion => "[IR+ジャイロ]",
        AimSource.Motion => "[センサーのみで保持中]",
        AimSource.Classic => "[クラシックコントローラー]",
        _ => "[照準なし]",
    };

    static void DrawFrame(Graphics g, Rectangle r, bool active)
    {
        g.FillRectangle(active ? SystemBrushes.Window : SystemBrushes.Control, r);
        using var grid = new Pen(SystemColors.ControlDark) { DashStyle = DashStyle.Dot };
        g.DrawLine(grid, r.Left + r.Width / 2, r.Top, r.Left + r.Width / 2, r.Bottom);
        g.DrawLine(grid, r.Left, r.Top + r.Height / 2, r.Right, r.Top + r.Height / 2);
        using var border = new Pen(active ? Color.DodgerBlue : SystemColors.ControlDark, active ? 2 : 1);
        g.DrawRectangle(border, r);
    }
}
