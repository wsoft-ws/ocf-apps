namespace shuttle.Pods;

public readonly record struct WiimoteButtons(
    bool A, bool B, bool One, bool Two, bool Plus, bool Minus, bool Home,
    bool Up, bool Down, bool Left, bool Right);

/// <param name="X">IRカメラ上のX座標(0~1023)</param>
/// <param name="Y">IRカメラ上のY座標(0~767)</param>
public readonly record struct IrDot(int X, int Y);

/// <summary>照準をどう決めたかの内訳(デバッグ表示用)</summary>
/// <param name="RawIr">IRだけから求めた照準</param>
/// <param name="Source">最終的な照準の出どころ</param>
/// <param name="Screen">狙っていると判定した画面(照準が無効でも、向きから判定したものが入る)</param>
/// <param name="Heading">リモコンの水平方向の向き(度)。中央の画面の中心を0とし、右が正</param>
/// <param name="Gyro">モーションプラスの状態</param>
/// <param name="YawRate">左右の角速度(deg/s、校正後)</param>
/// <param name="GyroGain">ジャイロからの移動量に掛けている、学習した係数</param>
public sealed record AimDetail(
    PodPointer RawIr, AimSource Source, ScreenSide Screen, double Heading,
    GyroState Gyro, double YawRate, (double X, double Y) GyroGain);

public enum GyroState
{
    None,           // モーションプラスなし(または有効化前)
    Calibrating,    // ゼロ点の校正待ち。一度静止させるまで照準には使わない
    Active,         // 照準・向きの推定に使っている
}

/// <summary>
/// デバッグ表示用の、あるPodのWiiリモコンの最新状態。ポーリングのたびに作り直す。
/// </summary>
/// <param name="Device">Wiiリモコンの種類とHIDのパス</param>
/// <param name="Connected">読み取りエラーがなく、5秒以内に応答を受け取っているか</param>
/// <param name="Pointer">aimで送る照準(IRとモーションセンサーから求めたもの)</param>
/// <param name="IrDots">IRカメラが捉えている点(最大4つ)</param>
/// <param name="Battery">電池残量(0~255)</param>
public sealed record PodStatus(
    long PodId,
    string Device,
    bool Connected,
    PodPointer Pointer,
    AimDetail Aim,
    WiimoteButtons Buttons,
    IReadOnlyList<IrDot> IrDots,
    byte Battery);
