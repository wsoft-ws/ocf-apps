# shuttle-mockup

[unity]と[mantle]の間でゲーム状況を同期する`shuttle`の仕様を満たすモック実装。実機のPod/Wiiリモコン/Bluetoothの代わりに簡易Web UIで操作する。

## 起動

```sh
go run .
```

- `PORT`(任意): Web UIのリッスンポート。デフォルト `8080`
- `TCP_PORT` / `UDP_PORT`(任意): shuttleのTCP/UDPポート。デフォルトどちらも `5001`
- `UNITY_UDP_PORT`(任意): aim/shotの送信先ポート。デフォルト `5001`

`http://localhost:8080` を開くと、セッション作成とpod(最大3つ)のaim/shot操作ができるWeb UIが表示される。
