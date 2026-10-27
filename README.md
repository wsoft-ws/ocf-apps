# ocf-apps
OCFサービスのモノレポ

Node製アプリ(`apps/geofront`, `apps/mcc`)はpnpm workspaceで管理している。依存関係はリポジトリルートで`pnpm install`し、各アプリのコマンドは`pnpm --filter <app> <script>`で実行する(例: `pnpm --filter mcc dev`)。

.NET製アプリ(`apps/shuttle`)はWindows Formsアプリで、`apps/shuttle/shuttle.slnx`をVisual Studioで開くか`dotnet build`でビルドする。
