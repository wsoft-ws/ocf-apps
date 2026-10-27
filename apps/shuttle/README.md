# shuttle

[unity]と[mantle]の間でゲーム状況を同期するWindows Formsアプリ。Unityとは TCP/5001・UDP/5001 で ND-JSON をやりとりする。

## 必要なもの

- Windows
- .NET 10 SDK
- Bluetoothでペアリング済みのWiiリモコン(Podごとに1台)

## ビルド・起動

Visual Studioで`shuttle.slnx`を開くか、以下を実行する。

```sh
dotnet build
dotnet run
```

## テスト

```sh
dotnet test shuttle.Tests
```

CI(`.github/workflows/ci-shuttle.yml`)はLinuxのarcランナーで動く。WinFormsに依存しないロジックは`shuttle.Core`に置き、テストはそれに対して行う。

## 設定(環境変数)

| 変数 | デフォルト | 説明 |
| --- | --- | --- |
| `MANTLE_URL` | `http://localhost/` | mantleのベースURL |
| `TCP_PORT` | `5001` | Unityからの接続を待ち受けるポート |
| `UDP_PORT` | `5001` | aim/shot送信に使う自分側のポート |
| `UNITY_UDP_PORT` | `5001` | aim/shotの送信先ポート(送信先IPはTCP接続してきたUnity) |
| `POD_IDS` | `1,2,3` | 検出順のWiiリモコンに割り当てるPodID(カンマ区切り) |

## 構成

| パス | 内容 |
| --- | --- |
| `Program.cs` / `Form1` | WinFormsの画面(ログ表示)と起動処理 |
| `shuttle.Core/Session/SessionManager.cs` | ゲーム前→ゲーム中→ゲーム後の流れ。Unity・mantle・Wiiリモコンの中継 |
| `shuttle.Core/Mantle/` | mantleのHTTP APIクライアント |
| `shuttle.Core/Unity/` | UnityとのTCPサーバー・UDP送信 |
| `shuttle.Core/Protocol/` | Unityとやりとりするメッセージ(ND-JSON)の定義 |
| `shuttle.Core/Pods/` | Podの入力(`IPodInput`)と、その実機実装`WiimoteHub`(Wiiリモコンの検出・ポーリング・振動) |
| `shuttle.Tests/` | `shuttle.Core`のテスト(xUnit) |
| `WiimoteApi/` | Wiiリモコンのライブラリ([Unity-Wiimote](https://github.com/Flafla2/Unity-Wiimote)の移植、MIT)と[hidapi](https://github.com/libusb/hidapi).dll(BSD)。ライセンスは`WiimoteApi/LICENSE.txt`・`WiimoteApi/native/win-x64/LICENSE-hidapi.txt`で、ビルド出力の`licenses/`にもコピーされる |
