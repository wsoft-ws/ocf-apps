using System.Numerics;

namespace shuttle.Pods;

public enum AimSource
{
    None,           // 照準なし(無効)
    Ir,             // IRのみ
    IrWithMotion,   // IRを基準に、ジャイロで動きを補ったもの
    Motion,         // IRが一時的に見えず、動きのセンサーだけで保っている
}

/// <param name="Yaw">左右の角速度(deg/s)</param>
/// <param name="Pitch">上下の角速度(deg/s)</param>
/// <param name="Roll">ひねりの角速度(deg/s)</param>
public readonly record struct GyroRates(double Yaw, double Pitch, double Roll);

/// <summary>1レポート分の入力</summary>
/// <param name="Dt">前のレポートからの経過時間(秒)</param>
/// <param name="Ir">IRから求めた照準(0~1、左下原点)。センサーバーが見えていなければnull</param>
/// <param name="Gyro">モーションプラスの角速度。モーションプラスがなければnull</param>
/// <param name="Accel">加速度(g)。WiimoteApiの座標系(上下+Z/-Z、左右+X/-X、前後-Y/+Y)</param>
public readonly record struct AimSample(double Dt, Vector2? Ir, GyroRates? Gyro, Vector3 Accel);

public readonly record struct AimEstimate(bool Valid, double X, double Y, AimSource Source);

/// <summary>
/// IRで求めた照準を基準に、ジャイロ・加速度で動きを補って照準を決める。
/// <list type="bullet">
/// <item>IRが見えている間は、動きのセンサーで予測した位置をIRの値へ寄せ続ける(ずれが大きければIRへ飛ぶ)</item>
/// <item>IRが一時的に見えなくなっても、少しの間は動きのセンサーだけで照準を保つ</item>
/// <item>センサーの向きや倍率は実機ごとに違いうるので、IRが見えている間の動きから学習する</item>
/// </list>
/// </summary>
public sealed class AimEstimator
{
    // IRカメラの視野角(度)。照準の0~1がおおよそこの角度に対応するので、角度→照準の移動量の初期値に使う
    const double CameraFovX = 33;
    const double CameraFovY = 23;

    // IRが見えなくなってから、動きのセンサーだけで照準を保つ時間(秒)。ジャイロはドリフトするので長くはしない
    const double HoldWithGyro = 1.0;
    const double HoldWithAccel = 0.15;

    // IRへ寄せる時定数(秒)。小さいほどIRに忠実で、大きいほどジャイロで滑らかになる
    const double CorrectionTau = 0.08;

    // 予測とIRがこれ以上ずれていたら、寄せずにIRの値へ飛ぶ(IRの見失い・再捕捉直後など)
    const double SnapDistance = 0.08;

    // IRの照準がこの範囲に収まったまま続いたら、リモコンは静止しているとみなす
    const double StillIrRange = 0.005;
    const int StillReports = 20;

    // 加速度の大きさが1gからこれ以上ずれているときは、振っている最中なので傾きを信用しない
    const double AccelTolerance = 0.15;

    readonly GainLearner gyroGainX = new();
    readonly GainLearner gyroGainY = new();
    readonly GainLearner accelGainY = new();

    double x, y;
    bool tracking;              // 有効な推定値を持っているか
    double sinceIr = double.PositiveInfinity;
    Vector2? lastIr;

    // ジャイロのゼロ点のずれ。最初に静止したときに合わせ、その後も静止しているときに少しずつ合わせる
    double biasYaw, biasPitch;
    bool biasInitialized;
    Vector3 accelAverage;
    Vector2 irAverage;
    int stillCount;
    double? lastAccelPitch;

    /// <summary>学習した、動きのセンサーからの移動量に掛ける係数(デバッグ表示用)</summary>
    public (double X, double Y) GyroGain => (gyroGainX.Gain, gyroGainY.Gain);

    public AimEstimate Update(in AimSample s)
    {
        var dt = Math.Clamp(s.Dt, 0, 0.1);
        UpdateStillness(s);
        var (mx, my) = s.Gyro is { } gyro ? PredictFromGyro(gyro, s.Accel, dt) : PredictFromAccel(s.Accel);
        var (gainX, gainY) = s.Gyro is null ? (0, accelGainY.Gain) : (gyroGainX.Gain, gyroGainY.Gain);

        if (tracking)
        {
            x += mx * gainX;
            y += my * gainY;
        }

        if (s.Ir is { } ir)
        {
            if (lastIr is { } prev)
            {
                if (s.Gyro is null)
                {
                    accelGainY.Observe(my, ir.Y - prev.Y);
                }
                else
                {
                    gyroGainX.Observe(mx, ir.X - prev.X);
                    gyroGainY.Observe(my, ir.Y - prev.Y);
                }
            }
            lastIr = ir;
            sinceIr = 0;

            // ジャイロがないときはIRをそのまま使う(加速度だけでは左右が分からず、滑らかにする役に立たない)
            var k = s.Gyro is null ? 1 : 1 - Math.Exp(-dt / CorrectionTau);
            if (!tracking || Math.Abs(ir.X - x) > SnapDistance || Math.Abs(ir.Y - y) > SnapDistance) k = 1;
            x += k * (ir.X - x);
            y += k * (ir.Y - y);
            tracking = true;
            return new(true, x, y, s.Gyro is null ? AimSource.Ir : AimSource.IrWithMotion);
        }

        lastIr = null;
        sinceIr += dt;
        var hold = s.Gyro is null ? HoldWithAccel : HoldWithGyro;
        if (tracking && sinceIr <= hold) return new(true, x, y, AimSource.Motion);

        tracking = false;
        return new(false, x, y, AimSource.None);
    }

    // ジャイロの角速度から、このレポートの間に照準がどれだけ動いたかを予測する
    (double X, double Y) PredictFromGyro(GyroRates gyro, Vector3 accel, double dt)
    {
        // 静止していればゼロ点を合わせる(静止中の角速度はドリフトそのもの)。
        // 念のため、合わせた後は大きな差(=実際に回している)を無視する
        if (stillCount >= StillReports)
        {
            if (!biasInitialized)
            {
                (biasYaw, biasPitch) = (gyro.Yaw, gyro.Pitch);
                biasInitialized = true;
            }
            else if (Math.Abs(gyro.Yaw - biasYaw) < 20 && Math.Abs(gyro.Pitch - biasPitch) < 20)
            {
                biasYaw += 0.01 * (gyro.Yaw - biasYaw);
                biasPitch += 0.01 * (gyro.Pitch - biasPitch);
            }
        }

        // リモコン基準の移動量。向き(符号)は実機でずれていても学習で吸収する
        var rx = -(gyro.Yaw - biasYaw) * dt / CameraFovX;
        var ry = (gyro.Pitch - biasPitch) * dt / CameraFovY;

        // リモコンをひねって持っていると上下左右が混ざるので、IRの照準と同じ方法で傾きを打ち消す
        var rotation = Math.Atan2(accel.Z, accel.X) - Math.PI / 2;
        var cos = Math.Cos(rotation);
        var sin = Math.Sin(rotation);
        return (rx * cos + ry * sin, -rx * sin + ry * cos);
    }

    // ジャイロがないときは、重力の向きから上下の傾きだけを求める(左右は分からない)
    (double X, double Y) PredictFromAccel(Vector3 accel)
    {
        if (Math.Abs(accel.Length() - 1) > AccelTolerance)
        {
            lastAccelPitch = null;
            return (0, 0);
        }

        var pitch = Math.Atan2(-accel.Y, Math.Sqrt(accel.X * accel.X + accel.Z * accel.Z)) * 180 / Math.PI;
        var dy = lastAccelPitch is { } last ? (pitch - last) / CameraFovY : 0;
        lastAccelPitch = pitch;
        return (0, dy);
    }

    // 静止の判定。加速度(重力の向き)では左右の回転が分からないので、IRの照準が止まっていることも条件にする。
    // IRが見えていないときは静止とみなさない
    void UpdateStillness(in AimSample s)
    {
        accelAverage += 0.1f * (s.Accel - accelAverage);
        var accelStill = Math.Abs(s.Accel.Length() - 1) < 0.05 && (s.Accel - accelAverage).Length() < 0.03;

        if (s.Ir is not { } ir)
        {
            stillCount = 0;
            return;
        }
        var irStill = stillCount > 0 && (ir - irAverage).Length() < StillIrRange;
        irAverage = irStill ? irAverage + 0.1f * (ir - irAverage) : ir;
        stillCount = accelStill && (irStill || stillCount == 0) ? stillCount + 1 : 0;
    }

    /// <summary>
    /// 予測した移動量と、IRで実際に動いた量を比べて、予測に掛ける係数を最小二乗で学習する。
    /// 古い観測ほど効きを弱くし、持ち方が変わっても追従できるようにする。
    /// </summary>
    sealed class GainLearner
    {
        const double Forget = 0.995;
        const double MinPredicted = 0.0005;     // 動きが小さすぎる観測はノイズなので使わない
        const double MaxActual = 0.2;           // IRの飛び(点の取り違えなど)は使わない
        const double MinEnergy = 1e-4;          // 十分な観測が貯まるまでは初期値のまま
        const double MinGain = 0.3;
        const double MaxGain = 3;

        double sxx, sxy;

        public double Gain { get; private set; } = 1;

        public void Observe(double predicted, double actual)
        {
            if (Math.Abs(predicted) < MinPredicted || Math.Abs(actual) > MaxActual) return;

            sxx = sxx * Forget + predicted * predicted;
            sxy = sxy * Forget + predicted * actual;
            if (sxx < MinEnergy) return;

            var gain = sxy / sxx;
            Gain = Math.CopySign(Math.Clamp(Math.Abs(gain), MinGain, MaxGain), gain);
        }
    }
}
