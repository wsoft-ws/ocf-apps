using System.Numerics;

namespace shuttle.Pods;

public enum AimSource
{
    None,           // 照準なし(無効)
    Ir,             // IRのみ
    IrWithMotion,   // IRを基準に、ジャイロで動きを補ったもの
    Motion,         // IRが一時的に見えず、動きのセンサーだけで保っている
    Button,         // ボタン入力モード(十字キー)
}

/// <summary>モーションプラスの1レポート分の値</summary>
/// <param name="YawRaw">左右の角速度の生の値(0~16383)</param>
/// <param name="PitchRaw">上下の角速度の生の値(0~16383)</param>
/// <param name="YawSlow">左右が低速(高精度)モードか。速く回すと高速モードになり、1あたりの角速度が変わる</param>
/// <param name="PitchSlow">上下が低速(高精度)モードか</param>
public readonly record struct GyroSample(int YawRaw, int PitchRaw, bool YawSlow, bool PitchSlow);

/// <summary>1レポート分の入力</summary>
/// <param name="Dt">前のレポートからの経過時間(秒)</param>
/// <param name="Ir">IRから求めた照準(0~1、左下原点)。センサーバーが見えていなければnull</param>
/// <param name="Gyro">モーションプラスの値。モーションプラスがなければnull</param>
/// <param name="Accel">加速度(g)。WiimoteApiの座標系(上下+Z/-Z、左右+X/-X、前後-Y/+Y)</param>
/// <param name="IsFresh">実際に届いた測定値か。新しいレポートがないポーリングではfalse</param>
public readonly record struct AimSample(double Dt, Vector2? Ir, GyroSample? Gyro, Vector3 Accel, bool IsFresh = true);

/// <summary>
/// プレイヤーを囲む3画面。中央の画面を正面に、左右の側面の画面が90度ずつ離れて置かれている。
/// 値は中央からの位置(-1:左、0:中央、1:右)。
/// </summary>
public enum ScreenSide { Left = -1, Center = 0, Right = 1 }

/// <param name="X">画面内の照準(0~1、左下原点)</param>
/// <param name="Y">画面内の照準(0~1、左下原点)</param>
/// <param name="Screen">狙っている画面</param>
/// <param name="Heading">リモコンの水平方向の向き(度)。中央の画面の中心を0とし、右が正</param>
public readonly record struct AimEstimate(bool Valid, double X, double Y, ScreenSide Screen, double Heading, AimSource Source);

/// <summary>
/// IRで求めた照準を基準に、ジャイロ・加速度で動きを補って照準を決める。
/// <list type="bullet">
/// <item>IRが見えている間は、動きのセンサーで予測した位置をIRの値へ寄せ続ける(ずれが大きければIRへ飛ぶ)</item>
/// <item>IRが一時的に見えなくなっても、少しの間は動きのセンサーだけで照準を保つ</item>
/// <item>センサーの向きや倍率は実機ごとに違いうるので、IRが見えている間の動きから学習する</item>
/// <item>3画面すべてにセンサーバーがあり、IRではどの画面のものか区別できない。
/// そのためジャイロでリモコンの水平方向の向きを追い、一番近い画面を狙っているとみなす。
/// IRが見えている間は、その画面の中の照準から向きを補正してドリフトを打ち消す</item>
/// <item>IRを見失って再び見えたときは、出ていった端と入ってきた端からも画面を判定する
/// (右へ出て左から入ってきたら右の画面)。見失っている間にジャイロで回った角度と食い違うときは、元の画面に留まる</item>
/// </list>
/// ジャイロはゼロ点を校正するまで(IRが見える状態で静止するまで)使わない。
/// ジャイロがない・校正前のリモコンは向きを追えないので、IRの出入りだけで画面を判定する(起動時は中央)。
/// </summary>
public sealed class AimEstimator
{
    // IRカメラの視野角(度)。照準の0~1がおおよそこの角度に対応するので、角度→照準の移動量の初期値に使う
    const double CameraFovX = 33;
    const double CameraFovY = 23;

    // 画面どうしの角度(度)。左側面・中央・右側面がプレイヤーを囲むように90度ずつ離れている
    const double ScreenSpacing = 90;

    // 画面の切り替えに持たせる余裕(度)。境目(45度)を越えてからさらにこれだけ回ったら隣の画面に切り替える
    const double ScreenSwitchMargin = 10;

    // IRが見えなくなってから、動きのセンサーだけで照準を保つ時間(秒)。ジャイロはドリフトするので長くはしない
    const double HoldWithGyro = 1.0;
    const double HoldWithAccel = 0.15;

    // IRへ寄せる時定数(秒)。小さいほどIRに忠実で、大きいほどジャイロで滑らかになる
    const double CorrectionTau = 0.08;

    // 予測とIRがこれ以上ずれていたら、寄せずにIRの値へ飛ぶ(IRの見失い・再捕捉直後など)
    const double SnapDistance = 0.08;

    // 校正区間の基準位置からこれ以上動いたら、静止時間を取り直す。
    const double StillIrRange = 0.01;

    // 加速度の大きさが1gからこれ以上ずれているときは、振っている最中なので傾きを信用しない
    const double AccelTolerance = 0.15;

    // IRの出入りによる画面の判定。最後に見えた照準がこれより端なら、その端から外へ出たとみなす。
    // センサーバーの片方の点が外に出ても、もう片方から位置を予測するので、消える直前の照準はほぼ0か1を越える
    const double IrExitEdge = 0.8;
    // 再び見えた照準がこれより端なら、その端から入ってきたとみなす
    const double IrEntryEdge = 0.35;
    // ジャイロがないときは、見失っている間に何をしたか分からないので、これ以上空いたら出入りで判定しない
    const double IrGapWithoutGyro = 3.0;
    // 隣の画面へ移るには、センサーバーのない約57度を回る必要があり、素早く振ってもこれ以上かかる(秒)。
    // これより短い途切れ(点の一時的な見失い・取り違え)では、反対の端から入ってきたように見えても画面を移さない
    const double IrMinMoveGap = 0.15;
    // 見失っている間にジャイロで出ていった向きへこれ以上回っていれば、隣の画面へ移ったとみなす(度)。
    // 隣へ移るときは約57度、戻るときはほぼ0度回るので、その間をとる。ジャイロの倍率がずれていても判定できるよう、間を広くとっている
    const double IrGyroMoveTurn = 28;

    readonly GyroCalibrator gyroCalibrator = new();
    readonly GainLearner gyroGainX = new();
    readonly GainLearner gyroGainY = new();
    readonly GainLearner accelGainY = new();

    double x, y;
    bool tracking;              // 有効な推定値を持っているか
    double sinceIr = double.PositiveInfinity;
    double sinceFresh;
    Vector2? lastIr;
    double heading;             // 水平方向の向き(度)。起動時は中央の画面を向いているとみなす
    ScreenSide screen = ScreenSide.Center;
    IrExit? irExit;             // IRを見失ったときの様子。再び見えたときに、どの画面に移ったかの判定に使う

    // 静止の判定に使う、加速度の平均とIRの基準位置
    Vector3 accelAverage;
    Vector2? stillIrAnchor;
    double? lastAccelPitch;

    /// <summary>学習した、ジャイロからの移動量に掛ける係数(デバッグ表示用)</summary>
    public (double X, double Y) GyroGain => (gyroGainX.Gain, gyroGainY.Gain);

    /// <summary>ジャイロのゼロ点を校正済みで、照準に使っているか(デバッグ表示用)</summary>
    public bool GyroCalibrated => gyroCalibrator.Calibrated;

    /// <summary>直近の左右の角速度(deg/s、校正後)。静止しているのに0から離れていればドリフトしている(デバッグ表示用)</summary>
    public double YawRate { get; private set; }

    public AimEstimate Update(in AimSample s)
    {
        var dt = Math.Clamp(s.Dt, 0, 0.1);
        if (!s.IsFresh)
        {
            // A cached angular velocity is not another measurement: never integrate it
            // or use it to advance calibration. Only the IR-loss timeout keeps running.
            sinceIr += dt;
            sinceFresh += dt;
            if (sinceFresh >= 0.1) gyroCalibrator.InterruptStillness();
            if (lastIr is not null)
                return Estimate(tracking, gyroCalibrator.Calibrated ? AimSource.IrWithMotion : AimSource.Ir);
            if (irExit is { } cachedExit)
                irExit = cachedExit with { Elapsed = cachedExit.Elapsed + dt };
            var cachedHold = gyroCalibrator.Calibrated ? HoldWithGyro : HoldWithAccel;
            if (sinceIr > cachedHold) tracking = false;
            return Estimate(tracking, tracking ? AimSource.Motion : AimSource.None);
        }
        sinceFresh = 0;
        var (accelStill, irMoving) = UpdateStillness(s);

        // ゼロ点の校正が済むまでは、ジャイロはないものとして扱う
        double? yawRate = null, pitchRate = null;
        if (s.Gyro is { } raw)
        {
            // Gravity alone cannot distinguish a stationary remote from a steady yaw.
            gyroCalibrator.Observe(raw, accelStill && s.Ir is not null && !irMoving, dt);
            if (gyroCalibrator.Calibrated) (yawRate, pitchRate) = gyroCalibrator.Rates(raw);
        }
        var useGyro = yawRate is not null;
        YawRate = yawRate ?? 0;

        var (mx, my) = useGyro ? PredictFromGyro(yawRate!.Value, pitchRate!.Value, s.Accel, dt) : PredictFromAccel(s.Accel);
        var (gainX, gainY) = useGyro ? (gyroGainX.Gain, gyroGainY.Gain) : (0, accelGainY.Gain);

        if (tracking)
        {
            x += mx * gainX;
            y += my * gainY;
        }

        // 向きは度で追う。照準の倍率(gainX)は画面内の見え方を合わせるためのものなので、ここでは符号だけ使う
        var turn = useGyro ? mx * CameraFovX * Math.Sign(gainX) : 0;
        if (useGyro)
        {
            heading = Math.Clamp(heading + turn, -180, 180);
            UpdateScreen();
        }

        if (s.Ir is { } ir)
        {
            if (lastIr is null && irExit is { } exit) SwitchScreenByIr(exit, ir);
            irExit = null;

            if (lastIr is { } prev)
            {
                if (useGyro)
                {
                    gyroGainX.Observe(mx, ir.X - prev.X);
                    gyroGainY.Observe(my, ir.Y - prev.Y);
                }
                else
                {
                    accelGainY.Observe(my, ir.Y - prev.Y);
                }
            }
            lastIr = ir;
            sinceIr = 0;

            // ジャイロがないときはIRをそのまま使う(加速度だけでは左右が分からず、滑らかにする役に立たない)
            var k = useGyro ? 1 - Math.Exp(-dt / CorrectionTau) : 1;
            if (!tracking || Math.Abs(ir.X - x) > SnapDistance || Math.Abs(ir.Y - y) > SnapDistance) k = 1;
            x += k * (ir.X - x);
            y += k * (ir.Y - y);
            tracking = true;

            // IRが見えているのは今の画面のセンサーバーなので、画面内の照準から向きを決め直してドリフトを打ち消す
            heading = ScreenCenter(screen) + (x - 0.5) * CameraFovX;
            return Estimate(true, useGyro ? AimSource.IrWithMotion : AimSource.Ir);
        }

        if (lastIr is { } last)
        {
            var edge = last.X >= IrExitEdge ? 1 : last.X <= 1 - IrExitEdge ? -1 : 0;
            irExit = new IrExit(screen, edge, Gyro: useGyro);
        }
        // 見失っている間にジャイロで回った角度を、画面の切り替え(UpdateScreen)とは別に足し合わせる。
        // 向き(heading)は倍率やドリフトのずれが積もった絶対値だが、こちらは見失ってからの差だけなので、ずれの影響が小さい
        if (irExit is { } gap)
            irExit = gap with { Elapsed = gap.Elapsed + dt, Turn = gap.Turn + turn, Gyro = gap.Gyro && useGyro };
        lastIr = null;
        sinceIr += dt;
        var hold = useGyro ? HoldWithGyro : HoldWithAccel;
        if (tracking && sinceIr <= hold) return Estimate(true, AimSource.Motion);

        tracking = false;
        return Estimate(false, AimSource.None);
    }

    AimEstimate Estimate(bool valid, AimSource source) => new(valid, x, y, screen, heading, source);

    static double ScreenCenter(ScreenSide side) => (int)side * ScreenSpacing;

    // 向きが今の画面から境目を越えて十分離れたら、隣の画面に切り替える。
    // 画面内の照準は画面ごとの座標なので、切り替えた分だけずらす
    void UpdateScreen()
    {
        var offset = heading - ScreenCenter(screen);
        var limit = ScreenSpacing / 2 + ScreenSwitchMargin;
        var next = offset > limit ? screen + 1 : offset < -limit ? screen - 1 : screen;
        if (next == screen || next < ScreenSide.Left || next > ScreenSide.Right) return;

        x -= (next - screen) * ScreenSpacing / CameraFovX;
        screen = next;
    }

    /// <param name="Screen">見失ったときの画面</param>
    /// <param name="Edge">照準が出ていった端(-1:左、1:右、0:端ではない。上下に外れた・手などで隠れたなど)</param>
    /// <param name="Elapsed">見失ってからの時間(秒)</param>
    /// <param name="Turn">見失ってからジャイロで回った角度(度、右が正)</param>
    /// <param name="Gyro">見失っている間ずっとジャイロを使えていたか</param>
    readonly record struct IrExit(ScreenSide Screen, int Edge, double Elapsed = 0, double Turn = 0, bool Gyro = false);

    // 画面どうしの間(約57度)にはセンサーバーがないので、隣の画面へ向くと照準は端から外へ出て、反対の端から入ってくる。
    // 右へ出て左から入ってきたら右の画面、同じ右から戻ってきたら元の画面とみなす。
    // ジャイロがあれば、見失っている間に出ていった向きへ十分回ったか(移った)、ほとんど回っていないか(戻った)も確かめ、
    // IRの出入りと食い違うときは画面を移さない(行きすぎより、元の画面に留まるほうが立て直しやすい)。
    // 端以外で見失った・入ってきたときは判定できないので、ジャイロの向き(なければ今の画面)のままにする
    void SwitchScreenByIr(IrExit exit, Vector2 ir)
    {
        if (exit.Edge == 0) return;
        var entry = ir.X <= IrEntryEdge ? -1 : ir.X >= 1 - IrEntryEdge ? 1 : 0;
        if (entry == 0) return;

        var irMoved = entry != exit.Edge;
        if (irMoved && exit.Elapsed < IrMinMoveGap)
        {
            screen = exit.Screen;
            return;
        }
        if (exit.Gyro)
        {
            var gyroMoved = exit.Turn * exit.Edge >= IrGyroMoveTurn;
            if (irMoved != gyroMoved)
            {
                screen = exit.Screen;
                return;
            }
        }
        else if (exit.Elapsed > IrGapWithoutGyro)
        {
            return;
        }

        var target = irMoved ? exit.Screen + exit.Edge : exit.Screen;
        if (target is < ScreenSide.Left or > ScreenSide.Right) return;

        // 照準は画面ごとの座標なので、このあとIRの値へ飛ぶ
        screen = target;
    }

    // ジャイロの角速度から、このレポートの間に照準がどれだけ動いたかを予測する
    static (double X, double Y) PredictFromGyro(double yawRate, double pitchRate, Vector3 accel, double dt)
    {
        // リモコン基準の移動量。向き(符号)は実機でずれていても学習で吸収する
        var rx = -yawRate * dt / CameraFovX;
        var ry = pitchRate * dt / CameraFovY;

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

    // 静止の判定材料。加速度(重力の向き)では左右の回転が分からないので、IRが見えていればその照準が動いていないかも返す
    (bool AccelStill, bool IrMoving) UpdateStillness(in AimSample s)
    {
        accelAverage += 0.1f * (s.Accel - accelAverage);
        var accelStill = Math.Abs(s.Accel.Length() - 1) < 0.05 && (s.Accel - accelAverage).Length() < 0.03;

        if (s.Ir is not { } ir)
        {
            stillIrAnchor = null;
            return (accelStill, false);
        }
        // A moving average follows a slow sweep and incorrectly calls it stationary.
        var irMoving = stillIrAnchor is not { } anchor || (ir - anchor).Length() >= StillIrRange;
        if (irMoving) stillIrAnchor = ir;
        return (accelStill, irMoving);
    }

    /// <summary>
    /// ジャイロのゼロ点(静止しているときの生の値)を校正し、角速度に変換する。
    /// 高速モードでは1あたりの角速度が変わるので、ゼロ点は倍率を掛ける前の生の値で持つ。
    /// </summary>
    sealed class GyroCalibrator
    {
        const double DegPerUnit = 0.05;             // 低速モードでの生の値1あたりの角速度(deg/s)
        const double FastScale = 2000.0 / 440.0;    // 高速モードでの倍率
        // 新しい測定値50件かつ0.5秒以上の静止を要求する。
        // その間の生の値のばらつきは2deg/s相当まで許し、平均をゼロ点にする。
        const int StillReports = 50;
        const double StillSeconds = 0.5;
        const int MaxSpread = 40;
        const double MaxDriftUpdate = 60;           // 校正後は、ゼロ点からこれ以上離れた値(3deg/s相当)は回しているとみなして使わない

        int count, minYaw, maxYaw, minPitch, maxPitch;
        double sumYaw, sumPitch;
        double zeroYaw, zeroPitch;
        double stillSeconds;

        public bool Calibrated { get; private set; }

        public void InterruptStillness()
        {
            count = 0;
            stillSeconds = 0;
        }

        /// <param name="mayBeStill">加速度・IRから見て静止している可能性があるか</param>
        public void Observe(GyroSample g, bool mayBeStill, double dt)
        {
            if (!mayBeStill || !g.YawSlow || !g.PitchSlow)
            {
                count = 0;
                stillSeconds = 0;
                return;
            }

            if (dt <= 0) return;

            if (count == 0)
            {
                (minYaw, maxYaw, minPitch, maxPitch) = (g.YawRaw, g.YawRaw, g.PitchRaw, g.PitchRaw);
                (sumYaw, sumPitch) = (0, 0);
            }
            (minYaw, maxYaw) = (Math.Min(minYaw, g.YawRaw), Math.Max(maxYaw, g.YawRaw));
            (minPitch, maxPitch) = (Math.Min(minPitch, g.PitchRaw), Math.Max(maxPitch, g.PitchRaw));
            if (maxYaw - minYaw > MaxSpread || maxPitch - minPitch > MaxSpread)
            {
                count = 0;
                stillSeconds = 0;
                return;
            }
            sumYaw += g.YawRaw;
            sumPitch += g.PitchRaw;
            stillSeconds += dt;
            if (++count < StillReports || stillSeconds < StillSeconds) return;

            var (meanYaw, meanPitch) = (sumYaw / count, sumPitch / count);
            count = 0;
            stillSeconds = 0;
            if (!Calibrated)
            {
                (zeroYaw, zeroPitch) = (meanYaw, meanPitch);
                Calibrated = true;
            }
            else if (Math.Abs(meanYaw - zeroYaw) < MaxDriftUpdate && Math.Abs(meanPitch - zeroPitch) < MaxDriftUpdate)
            {
                zeroYaw += 0.2 * (meanYaw - zeroYaw);
                zeroPitch += 0.2 * (meanPitch - zeroPitch);
            }
        }

        public (double Yaw, double Pitch) Rates(GyroSample g) => (
            (g.YawRaw - zeroYaw) * DegPerUnit * (g.YawSlow ? 1 : FastScale),
            (g.PitchRaw - zeroPitch) * DegPerUnit * (g.PitchSlow ? 1 : FastScale));
    }

    /// <summary>
    /// 予測した移動量と、IRで実際に動いた量を比べて、予測に掛ける係数を最小二乗で学習する。
    /// 古い観測ほど効きを弱くし、持ち方が変わっても追従できるようにする。
    /// ノイズで係数(特に符号)が暴れないよう、予測と実際の動きの相関がはっきりしているときだけ更新する。
    /// </summary>
    sealed class GainLearner
    {
        const double Forget = 0.995;
        const double MinMove = 0.001;           // 予測・実際どちらかの動きが小さすぎる観測はノイズなので使わない
        const double MaxActual = 0.2;           // IRの飛び(点の取り違えなど)は使わない
        const double MinEnergy = 1e-3;          // 十分な観測が貯まるまでは更新しない
        const double MinCorrelation = 0.7;
        const double MinGain = 0.5;
        const double MaxGain = 2;

        double sxx, sxy, syy;

        public double Gain { get; private set; } = 1;

        public void Observe(double predicted, double actual)
        {
            if (Math.Abs(predicted) < MinMove || Math.Abs(actual) < MinMove || Math.Abs(actual) > MaxActual) return;

            sxx = sxx * Forget + predicted * predicted;
            sxy = sxy * Forget + predicted * actual;
            syy = syy * Forget + actual * actual;
            if (sxx < MinEnergy || Math.Abs(sxy) < MinCorrelation * Math.Sqrt(sxx * syy)) return;

            var gain = sxy / sxx;
            Gain = Math.CopySign(Math.Clamp(Math.Abs(gain), MinGain, MaxGain), gain);
        }
    }
}
