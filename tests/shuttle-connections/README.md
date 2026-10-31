# Wiiリモコンの接続回復テスト

```powershell
dotnet run --project tests/shuttle-connections/shuttle-connections.csproj
```

外部テストパッケージは不要。実際のWiimoteHubとWiimoteApiをコンパイルし、HIDのネイティブ境界だけを模擬する。Bluetooth設定や実機にはアクセスしない。

自動検出、旧型とTR型の同時検出、オープン失敗、読み書きの失敗、送信待ちの取り消し、ハンドルの再利用、無応答時の連射停止・接続解放、PodIDの保持、終了時の解放を検証する。無応答タイムアウトを実時間で待つため、実行には約25秒かかる。

電波状況、Windows側のBluetooth再接続、ペアリング、実際のIR・モーションプラス初期化の成功は実機で確認する必要がある。
