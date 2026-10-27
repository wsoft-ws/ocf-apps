using shuttle.Pods;

namespace shuttle.DebugViews;

/// <summary>
/// 各Wiiリモコンのどのボタンが押されているかを、実物に近い配置で表示する。
/// </summary>
public sealed class ButtonDebugForm(Func<IReadOnlyList<PodStatus>> statuses) : PodDebugForm(statuses, "デバッグ: ボタン")
{
    // 実物の配置を、幅5・高さ9.5のグリッド上の中心座標で表す
    const float GridWidth = 5f;
    const float GridHeight = 9.5f;

    // 十字キーは四角に三角形、それ以外は丸にラベルで描く
    enum Shape { Round, Up, Down, Left, Right }

    static readonly (string Label, float X, float Y, Shape Shape, Func<WiimoteButtons, bool> Pressed)[] ButtonLayout =
    [
        ("", 2.5f, 0.6f, Shape.Up, b => b.Up),
        ("", 1.5f, 1.6f, Shape.Left, b => b.Left),
        ("", 3.5f, 1.6f, Shape.Right, b => b.Right),
        ("", 2.5f, 2.6f, Shape.Down, b => b.Down),
        ("A", 2.5f, 4.1f, Shape.Round, b => b.A),
        ("B", 4.6f, 4.1f, Shape.Round, b => b.B),
        ("−", 1.5f, 5.6f, Shape.Round, b => b.Minus),
        ("HOME", 2.5f, 5.6f, Shape.Round, b => b.Home),
        ("+", 3.5f, 5.6f, Shape.Round, b => b.Plus),
        ("1", 2.5f, 7.4f, Shape.Round, b => b.One),
        ("2", 2.5f, 8.6f, Shape.Round, b => b.Two),
    ];

    protected override void DrawPod(Graphics g, Rectangle bounds, PodStatus status)
    {
        var unit = Math.Min(bounds.Width / GridWidth, bounds.Height / GridHeight);
        var originX = bounds.Left + (bounds.Width - unit * GridWidth) / 2;
        var originY = bounds.Top + (bounds.Height - unit * GridHeight) / 2;
        var size = unit * 0.85f;

        // リモコン本体の輪郭(Bは裏面のトリガーなので外に出している)
        using (var body = new Pen(SystemColors.ControlDark, 2))
        {
            g.DrawRectangle(body, originX + unit * 0.8f, originY, unit * 3.4f, unit * GridHeight);
        }

        using var labelFont = new Font(Font.FontFamily, Math.Max(6f, size * 0.28f), FontStyle.Bold, GraphicsUnit.Pixel);
        foreach (var (label, x, y, shape, pressed) in ButtonLayout)
        {
            var rect = new RectangleF(originX + x * unit - size / 2, originY + y * unit - size / 2, size, size);
            var on = pressed(status.Buttons);
            var foreground = on ? Color.White : SystemColors.ControlText;
            using var fill = new SolidBrush(on ? Color.DodgerBlue : SystemColors.Control);

            if (shape == Shape.Round)
            {
                g.FillEllipse(fill, rect);
                g.DrawEllipse(SystemPens.ControlDark, rect);
                TextRenderer.DrawText(g, label, labelFont, Rectangle.Round(rect), foreground,
                    TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
            }
            else
            {
                g.FillRectangle(fill, rect);
                g.DrawRectangle(SystemPens.ControlDark, rect.X, rect.Y, rect.Width, rect.Height);
                using var arrow = new SolidBrush(foreground);
                g.FillPolygon(arrow, Arrow(rect, shape));
            }
        }
    }

    static PointF[] Arrow(RectangleF rect, Shape direction)
    {
        var cx = rect.X + rect.Width / 2;
        var cy = rect.Y + rect.Height / 2;
        var r = rect.Width * 0.22f;
        return direction switch
        {
            Shape.Up => [new(cx, cy - r), new(cx + r, cy + r), new(cx - r, cy + r)],
            Shape.Down => [new(cx, cy + r), new(cx - r, cy - r), new(cx + r, cy - r)],
            Shape.Left => [new(cx - r, cy), new(cx + r, cy - r), new(cx + r, cy + r)],
            _ => [new(cx + r, cy), new(cx - r, cy + r), new(cx - r, cy - r)],
        };
    }
}
