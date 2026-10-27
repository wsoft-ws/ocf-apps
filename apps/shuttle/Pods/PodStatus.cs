namespace shuttle.Pods;

public readonly record struct WiimoteButtons(
    bool A, bool B, bool One, bool Two, bool Plus, bool Minus, bool Home,
    bool Up, bool Down, bool Left, bool Right);

/// <param name="X">IRカメラ上のX座標(0~1023)</param>
/// <param name="Y">IRカメラ上のY座標(0~767)</param>
public readonly record struct IrDot(int X, int Y);

/// <summary>
/// デバッグ表示用の、あるPodのWiiリモコンの最新状態。ポーリングのたびに作り直す。
/// </summary>
/// <param name="Device">Wiiリモコンの種類とHIDのパス</param>
/// <param name="Connected">直近の読み取りでエラーがなかったか</param>
/// <param name="IrDots">IRカメラが捉えている点(最大4つ)</param>
/// <param name="Battery">電池残量(0~255)</param>
public sealed record PodStatus(
    long PodId,
    string Device,
    bool Connected,
    PodPointer Pointer,
    WiimoteButtons Buttons,
    IReadOnlyList<IrDot> IrDots,
    byte Battery);
