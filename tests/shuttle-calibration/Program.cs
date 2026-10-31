using System.Numerics;
using shuttle.Pods;

static void Check(bool condition, string message)
{
    if (!condition) throw new Exception(message);
    Console.WriteLine($"PASS: {message}");
}

static AimSample Sample(int raw = 8000, double dt = 0.01, bool fresh = true, Vector2? ir = null)
    => new(dt, ir, new GyroSample(raw, 8000, true, true), Vector3.UnitZ, fresh);

static AimEstimator Calibrated()
{
    var estimator = new AimEstimator();
    for (int i = 0; i < 180; i++) estimator.Update(Sample(ir: new(0.5f, 0.5f)));
    Check(estimator.GyroCalibrated, "Fresh stationary measurements calibrate the gyro");
    return estimator;
}

var cached = new AimEstimator();
cached.Update(Sample(ir: new(0.5f, 0.5f)));
for (int i = 0; i < 200; i++) cached.Update(Sample(fresh: false, ir: new(0.5f, 0.5f)));
Check(!cached.GyroCalibrated, "Cached measurements cannot complete calibration");

var burst = new AimEstimator();
for (int i = 0; i < 200; i++) burst.Update(Sample(dt: 0.0001, ir: new(0.5f, 0.5f)));
Check(!burst.GyroCalibrated, "A burst of reports cannot replace half a second of stillness");

var sweep = new AimEstimator();
for (int i = 0; i < 300; i++) sweep.Update(Sample(raw: 8100, ir: new(0.1f + i * 0.001f, 0.5f)));
Check(!sweep.GyroCalibrated, "A slow steady IR sweep is not mistaken for stationary bias");

var hidden = new AimEstimator();
for (int i = 0; i < 200; i++) hidden.Update(Sample(raw: 8100));
Check(!hidden.GyroCalibrated, "Constant yaw without visible IR is not learned as zero");

var hold = Calibrated();
var moved = hold.Update(Sample(raw: 8100, ir: new(0.5f, 0.5f)));
for (int i = 0; i < 80; i++)
{
    var next = hold.Update(Sample(raw: 8100, fresh: false, ir: new(0.5f, 0.5f)));
    CheckPosition(next, moved);
}
Check(true, "An old nonzero angular velocity cannot move a stationary cached pointer");

var lost = Calibrated();
var first = lost.Update(Sample(raw: 8100));
var predicted = lost.Update(Sample(raw: 8100));
Check(predicted.Valid && predicted.X < first.X, "Genuine gyro motion still works during brief IR loss");
for (int i = 0; i < 110; i++) predicted = lost.Update(Sample(raw: 8100, fresh: false));
Check(!predicted.Valid, "Cached reports still expire the IR-loss hold timer");

var biased = Calibrated();
for (int i = 0; i < 700; i++) biased.Update(Sample(raw: 8020));
Check(Math.Abs(biased.YawRate - 1) < 0.001, "No-IR motion does not silently change an established zero");
for (int i = 0; i < 1600; i++) biased.Update(Sample(raw: 8020, ir: new(0.5f, 0.5f)));
Check(Math.Abs(biased.YawRate) < 0.02, "Visible stationary IR allows temperature drift to be corrected");

var crossing = new AimEstimator();
crossing.Update(new AimSample(0.01, new Vector2(0.99f, 0.5f), null, Vector3.UnitZ));
crossing.Update(new AimSample(0.01, null, null, Vector3.UnitZ));
for (int i = 0; i < 20; i++) crossing.Update(new AimSample(0.01, null, null, Vector3.UnitZ, IsFresh: false));
var entered = crossing.Update(new AimSample(0.01, new Vector2(0.01f, 0.5f), null, Vector3.UnitZ));
Check(entered.Screen == ScreenSide.Right, "IR screen crossing still works across cached polling intervals");

var gyroOnly = Calibrated();
AimEstimate gyroResult = default;
for (int i = 0; i < 100; i++)
    gyroResult = gyroOnly.Update(Sample(raw: 6000));
Check(gyroResult.Screen == ScreenSide.Center && Math.Abs(gyroOnly.YawRate) > 1,
    "Gyro rotation alone cannot change the selected screen");

var irOnly = Calibrated();
Check(Cross(irOnly, 0.99f, 0.01f).Screen == ScreenSide.Right,
    "IR crossing selects the right screen even when calibrated gyro reports no rotation");
Check(Cross(irOnly, 0.99f, 0.01f).Screen == ScreenSide.Right,
    "IR crossing cannot move beyond the rightmost screen");
Check(Cross(irOnly, 0.01f, 0.99f).Screen == ScreenSide.Center &&
      Cross(irOnly, 0.01f, 0.99f).Screen == ScreenSide.Left,
    "IR crossing selects the left screen without requiring gyro rotation");

var returns = Calibrated();
Check(Cross(returns, 0.99f, 0.99f).Screen == ScreenSide.Center,
    "Returning through the same IR edge keeps the current screen");
Check(Cross(returns, 0.99f, 0.01f, gapSamples: 4).Screen == ScreenSide.Center,
    "A brief IR dropout does not move the screen");
Check(Cross(returns, 0.99f, 0.01f, gapSamples: 310).Screen == ScreenSide.Center,
    "A long IR dropout does not move the screen");
Check(Cross(returns, 0.5f, 0.01f).Screen == ScreenSide.Center,
    "Losing IR away from an edge does not move the screen");

static AimEstimate Cross(AimEstimator estimator, float exitX, float entryX, int gapSamples = 20)
{
    estimator.Update(Sample(ir: new(exitX, 0.5f)));
    for (int i = 0; i < gapSamples; i++) estimator.Update(Sample());
    return estimator.Update(Sample(ir: new(entryX, 0.5f)));
}

static void CheckPosition(AimEstimate next, AimEstimate previous)
{
    if (!next.Valid || Math.Abs(next.X - previous.X) > 1e-12 || Math.Abs(next.Y - previous.Y) > 1e-12)
        throw new Exception("Cached pointer moved");
}
