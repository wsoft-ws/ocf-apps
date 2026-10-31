# Shuttle calibration regression tests

Run from the repository root:

```powershell
dotnet run --project tests/shuttle-calibration/shuttle-calibration.csproj
```

Uses synthetic IR, acceleration and gyro measurements; no Bluetooth device is opened.
Checks fresh versus cached reports, minimum calibration time, slow rotation, IR loss,
stationary pointer holding, input ordering through the estimator, and bias correction.
