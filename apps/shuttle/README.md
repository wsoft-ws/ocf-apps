# shuttle

[unity]と[mantle]の間でゲーム状況を同期するWindows Formsアプリ。Unityとは TCP/5001 と UDP(ポートは自動ネゴシエーション) で ND-JSON をやりとりする。

## 必要なもの

- Windows
- .NET 10 SDK
- Bluetoothでペアリング済みのWiiリモコン(Podごとに1台)

## Wiiリモコンの接続・再接続

初回はWindowsのBluetooth設定からペアリングする。shuttleは2秒ごとにWindowsに接続されたHIDデバイスを探すため、起動後にリモコンを接続した場合も「再検出」を押す必要はない。
電源が切れているリモコンはPCから起こせないので、本体のボタン操作が必要になる。TR型が接続されない場合は電池カバー内のSYNCボタンを押す。
自動検出はWindowsにHIDデバイスが現れた後の処理で、Bluetoothのペアリングやコード10などのドライバエラーの修復は行わない。

通信エラーが出た接続は解放し、次の自動検出で開き直す。3秒ごとのステータス要求で応答を確認し、5秒間応答がなければ照準・連射を止め、12秒間応答がなければ接続を解放する。
再接続時はIRとモーションプラスを初期化し直す。MACアドレスとPodIDの対応を「Podの割り当て」で保存しておくと、アプリを再起動しても割り当てが変わらない。未保存の場合も、同じ起動中はMACアドレスごとのPodIDを保持する。

Bluetoothアダプターのドライバや電波状態に起因する切断自体は、この処理で解消するとは限らない。

## ビルド・起動

Visual Studioで`shuttle.slnx`を開くか、以下を実行する。

```sh
dotnet build
dotnet run
```

## Unityとの通信

TCP/UDPとも1行1メッセージのJSON(ND-JSON)。定義は`Protocol/UnityMessages.cs`。
UnityがTCPで接続しておき、shuttleのメイン画面からセッションを始める(`session_prepare`は最後に接続してきたUnityに送る)。

UDPはTCPのような固定ポートの待受がなく、同じPCでshuttleとUnityを動かすと固定ポートどうしが競合するため、ポート番号は固定せずTCPでネゴシエーションする。
shuttle・UnityともUDPの送信元ポートはOSに自動割当させ、Unityは自分の受信ポートを`session_ready`の`udpPort`でshuttleへ通知し、shuttleはそのポート宛にaim/shotを送る。

| 方向 | type | 内容 |
| --- | --- | --- |
| shuttle→Unity (TCP) | `session_prepare` | セッション開始。shuttleの画面でセッションIDを指定して「セッション開始」を押すと、mantleから各Podの特殊弾頭を取って送る。`success`は常に`true`(mantleへの問い合わせに失敗した場合は送らない) |
| Unity→shuttle (TCP) | `session_ready` | 準備完了。`success:true`でゲーム中になり、shuttleは予約を`playing`にする。セッションで使うPodのWiiリモコンはLEDがすべて1秒間点滅し、1秒間振動する(仮想デバイスは枠が光る)。`udpPort`にUnityのUDP受信ポートを入れる(shuttleはこのポート宛にaim/shotを送る)。`success:false`なら待機に戻る(予約は`ready`のまま) |
| Unity→shuttle (TCP) | `elementario` | ゲーム中の特殊弾頭の変更(`podId`・`warheadId`)。返信はしない。以降のshotの`warheadId`が変わる |
| shuttle→Unity (UDP) | `aim` | 照準(Wiiリモコンが動いたとき) |
| shuttle→Unity (UDP) | `shot` | 発射。照準に加え、撃ったときの`warheadId`を含む。トリガー(Bボタン)を引いた瞬間に1発、引きっぱなしの間は連射の間隔ごとに送る |
| Unity→shuttle (TCP) | `session_end` | セッション終了。shuttleは予約を`completed`にして`session_end_ack`を返す |
| shuttle→Unity (TCP) | `session_end_ack` | 終了の確認 |

## 連射

トリガーを引いた瞬間に1発撃ち、引きっぱなしの間は連射の間隔ごとに撃ち続ける(素早く連打したときは、引いた分だけすぐに撃つ)。
間隔は撃つときの特殊弾頭で決まり、`Session/SessionManager.cs`の`FireInterval`(通常1000ms)と`FireIntervalByWarhead`(弾頭2は500ms)で調整する。
引きっぱなしの途中でelementarioにより弾頭が変わると、その時点から新しい間隔になる。

## 照準の決め方

`Pods/AimEstimator.cs`。IR(センサーバー)から求めた照準を基準に、モーションセンサーで補う。

- **IR**: 照準の基準。見えている間は、推定した照準を常にIRの値へ寄せる(大きくずれていればIRの値へ飛ぶ)
- **ジャイロ(Wii MotionPlus)**: 付いていれば自動で有効化し、IRの更新の合間の動きを角速度で補って滑らかにする。IRが一時的に見えなくなっても1秒間は照準を保つ
- **加速度**: リモコンのひねり(ロール)の補正と、ジャイロがないときの上下の補完に使う
- ジャイロの向き・倍率はIRが見えている間の動きから自動で学習し、ゼロ点のずれは静止中(IRの照準も加速度も止まっているとき)に合わせる
- 起動・再接続後は中央のセンサーバーへ向けて1秒以上静止させる。校正には新しい測定値50件と0.5秒以上の静止が必要で、IRが見えない間はゼロ点を更新しない。
- 新しいレポートが届かなかったポーリングでは、前回の角速度を再積分したり校正の測定回数に加えたりせず、最後の照準を保持する。IRを見失った状態の保持時間と接続タイムアウトは引き続き適用する。
- **画面(screen)の判定**: IRの出入りだけで左右の画面移動を判定する(起動時は中央)。ジャイロは画面内の照準補完と向きのデバッグ表示に使い、画面切り替えには使わない。
- **IRの出入りによる画面の判定**: 右端で見失い左端で再捕捉したら右の画面、左端で見失い右端で再捕捉したら左の画面へ移る。同じ端へ戻った場合、端以外で見失った場合、0.15秒未満または3秒超の途切れでは現在の画面を保つ。
- **ボタン入力モード**: Homeボタンを押すとIR・ジャイロを使わないモードに切り替わり(常にvalid)、十字キーで照準を動かす。-/Home/+ボタンで狙う画面を左/中央/右に切り替える(ボタンモード中のHomeは中央選択に使う)。Aボタンで通常モードに戻る。発射は変わらず本体のBボタン

## デバッグ画面

メイン画面(セッション開始・ログ表示)のメニュー「デバッグ」から開く。どちらもPodに割り当てたWiiリモコンを横に並べて表示する。

- **照準**: 1Podを1行にし、上から見たリモコンの向き(コンパス)、3画面(左側面・中央・右側面。狙っている画面を青枠)の中のaimで送る照準(左下原点の0~1、赤の十字)とIRだけから求めた位置(灰色の丸)、照準の出どころ・向きの角度・ジャイロの学習係数、IRカメラが捉えている点の生データを表示する
- **ボタン**: 押されているボタン(Bはトリガー)
- **エミュレーター**: mantleとUnityをエミュレートし、セッションのステップ(待機→準備→ゲーム中→終了)を手で進める
  - mantle: 「mantleをエミュレートする」にすると本物のmantleへは送らず、表で決めたPod構成(PodIDと特殊弾頭ID)の予約を返す。「エラーを返す」でmantleの障害も試せる
  - Unity: 「セッション開始」でエミュレーターに向けてセッションを始め(session_prepareを受け取る)、ボタンでsession_ready/elementario/session_endをshuttleへ送る。shuttleからのTCPのメッセージを表示する。shuttleが送るaim/shotはネットワークには送らずに表示する
  - 「リセット」でセッションを破棄して待機に戻す(mantle・Unityには何も送らない)
  - 本物のUnityがつながっていても使える(セッションは1つなので、後から来たほうで上書きされる)

## 設定(環境変数)

| 変数 | デフォルト | 説明 |
| --- | --- | --- |
| `MANTLE_URL` | `http://localhost/` | mantleのベースURL。メイン画面の「mantle URL」でも変更できる(起動中のみ有効) |
| `TCP_PORT` | `5001` | Unityからの接続を待ち受けるポート |
| `POD_IDS` | `1,2,3` | 検出順のWiiリモコンに割り当てるPodID(カンマ区切り)。「Podの割り当て」を1つでも設定すると使わない |

## Podの割り当て

メニュー「設定 → Podの割り当て」で、WiiリモコンのMACアドレス(または仮想デバイス)ごとにPodIDを決める。

- 検出したリモコンは自動で行に追加される。「振動させる」で選んだ行のリモコンが1秒振動するので、どれがどのリモコンか確かめられる
- 「保存して適用」で`%LOCALAPPDATA%\shuttle\pods.json`に保存し、すぐに割り当て直す(次回起動時も使う)
- 1つでも割り当てがあれば、割り当てたリモコンだけを使う。PodIDが空のリモコンは使わない。割り当てがなければ、検出順に`POD_IDS`を割り当てる
- 接続中のリモコンは電池残量も表示する(30秒ごとに問い合わせる。20%未満は赤)
- 「中央のみ」にしたWiiリモコンは左右の画面へ移らず、常に中央の画面を狙っているものとして扱う(IRの出入りによる判定も、ボタンモードの-/+による切り替えも効かない)
- LEDはPodIDの小さい順に1~4番目が点く(session_readyの合図で1秒間すべて点滅した後も、この表示に戻る)
- 起動後にペアリングしたリモコンは「再検出」で拾う
- MACアドレスはhidapiのシリアル番号(WindowsではBluetoothアドレス)から取る

### 仮想デバイス

Wiiリモコンがなくても、shuttleとUnityの動きを確かめられる。

- 「Podの割り当て」の「仮想デバイスを追加」で`virtual-1`などの行を足し、PodIDを入れて保存すると、操作画面(「設定 → 仮想デバイス」)が開く
- 操作画面には仮想デバイスごとに3画面(左側面・中央・右側面)が並ぶ。画面の上でマウスを動かすとaim、左クリックでshot(押しっぱなしで連射)。画面の外に出ると照準は無効になる
- Wiiリモコンと同じイベントとして流れるので、セッション・連射・弾頭の処理は実機と同じものを通る。振動は画面の枠が光る
- Wiiリモコンと混ぜて使える(例: Pod 1は実機、Pod 2・3は仮想)。デバッグ画面(照準・ボタン)にも表示される(ボタンは常に押していない扱い)

## 構成

| パス | 内容 |
| --- | --- |
| `Session/SessionManager.cs` | ゲーム前→ゲーム中→ゲーム後の流れ。Unity・mantle・Wiiリモコンの中継 |
| `Mantle/` | mantleのHTTP APIクライアント |
| `Unity/` | UnityとのTCPサーバー・UDP送信 |
| `Protocol/` | Unityとやりとりするメッセージ(ND-JSON)の定義 |
| `Pods/WiimoteHub.cs` | Wiiリモコンの検出・Podへの割り当て・ポーリング・振動。デバッグ表示用の最新状態(`PodStatus`)も持つ |
| `Pods/PodAssignments.cs` | MACアドレスとPodIDの対応の保存・読み込み |
| `PodAssignmentForm.cs` | Podの割り当て画面 |
| `Pods/VirtualPod.cs`・`VirtualPodForm.cs` | 仮想デバイスと、それをマウスで操作する画面 |
| `DebugViews/` | デバッグ画面(照準・ボタン・エミュレーター) |
| `Emulation/` | デバッグ用のmantle・Unityのエミュレーター |
| `WiimoteApi/` | Wiiリモコンのライブラリ([Unity-Wiimote](https://github.com/Flafla2/Unity-Wiimote)の移植、MIT)と[hidapi](https://github.com/libusb/hidapi).dll(BSD)。ライセンスは`WiimoteApi/LICENSE.txt`・`WiimoteApi/native/win-x64/LICENSE-hidapi.txt`で、ビルド出力の`licenses/`にもコピーされる |
