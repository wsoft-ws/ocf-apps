# Changelog

## [v0.0.9](https://github.com/wsoft-ws/ocf-apps/compare/v0.0.8...v0.0.9) - 2026-10-08

- fix: resolve Dockerfile path from repo root in deploy workflows by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/70

## [v0.0.8](https://github.com/wsoft-ws/ocf-apps/compare/v0.0.7...v0.0.8) - 2026-10-08

- fix(ci): build-and-pushのYAML構文エラーを修正 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/62
- feat(geofront): B×C通しデザインのホーム画面と降下演出を実装 by @ikotome in https://github.com/wsoft-ws/ocf-apps/pull/67
- fix(geofront): vite previewのEROFSエラーを修正 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/68
- fix(geofront): 遷移ボタンのフォーカスリングを配色に合わせる by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/69
- chore(deps): update songmu/tagpr action to v1.21.2 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/64

## [v0.0.7](https://github.com/wsoft-ws/ocf-apps/compare/v0.0.6...v0.0.7) - 2026-10-05

- feat(workspace): geofront/mccをpnpm workspaceに移行 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/42
- chore(deps): update docker/login-action action to v4 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/44
- chore(deps): update docker/build-push-action action to v7 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/43
- feat(ci): geofront/mccにKnipを導入しoxlintとあわせてreviewdogで出力する by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/54
- chore(deps): update pnpm/action-setup action to v6 - autoclosed by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/53
- chore(deps): update peter-evans/create-pull-request action to v8 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/52
- chore(deps): update docker/setup-buildx-action action to v4 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/51
- chore(deps): update pnpm to v12.9.1 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/50
- chore(deps): update dependency baseline-browser-mapping to v2.11.27 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/25
- chore(deps): update nginxinc/nginx-unprivileged:1.31.6-trixie docker digest to ce13173 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/55
- chore(deps): update dependency @types/node to v24.19.1 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/46
- chore(deps): update dependency typescript to v7 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/40
- chore(deps): update dependency vite to v8.3.2 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/47
- chore(deps): update dependency @tanstack/react-query to v5.104.1 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/48

## [v0.0.6](https://github.com/wsoft-ws/ocf-apps/compare/v0.0.5...v0.0.6) - 2026-10-02

- ci: mainへのpush毎にstg環境へ自動デプロイする by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/18
- feat(mcc): 本日の予約をデイカレンダーで表示 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/20
- feat(mcc): 空き枠から予約を作成 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/21
- mcc: rename reservation labels by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/22
- feat(mcc): クルー採用通知を発行 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/23
- Configure Renovate by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/1
- feat(mcc): 発行者をブラウザに保存して自動入力する by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/27
- chore(ci): stgマニフェスト更新をPR+automergeから直接pushに変更 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/30
- 新規予約フォームでクルー人数を指定して事前追加できるようにする by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/31
- 予約詳細画面に作成日時を表示する by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/32
- feat(geofront): TanStack Startで新規アプリgeofrontを追加 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/35
- fix(geofront): CreateContainerConfigErrorを修正(runAsUser/runAsGroup明示) by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/38
- fix(geofront): readOnlyRootFilesystem環境でのvite preview起動失敗を修正 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/41
- chore(deps): update nginxinc/nginx-unprivileged:1.30.5-trixie docker digest to 9eab4f9 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/24
- chore(deps): update actions/setup-go action to v7 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/37
- chore(deps): update actions/setup-node action to v7 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/39
- chore(deps): update songmu/tagpr action to v1.21.1 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/33
- chore(deps): update actions/checkout action to v7 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/36
- chore(deps): update nginxinc/nginx-unprivileged docker tag to v1.31.6 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/29
- chore(deps): update terraform vault to v5.12.0 by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/34
- chore(deps): update golang docker tag to v1.27 - autoclosed by @renovate[bot] in https://github.com/wsoft-ws/ocf-apps/pull/28

## [v0.0.5](https://github.com/wsoft-ws/ocf-apps/compare/v0.0.4...v0.0.5) - 2026-10-01

- mcc: account/apps/mccと同じ構成で作り直し、mantleを内部API化 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/16

## [v0.0.4](https://github.com/wsoft-ws/ocf-apps/compare/v0.0.3...v0.0.4) - 2026-10-01

- mcc: Dockerビルドをoffline npmキャッシュ + glibcベースに修正 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/14

## [v0.0.3](https://github.com/wsoft-ws/ocf-apps/compare/v0.0.2...v0.0.3) - 2026-10-01

- mcc: 予約管理の社内向け管理画面を追加 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/12

## [v0.0.2](https://github.com/wsoft-ws/ocf-apps/compare/v0.0.1...v0.0.2) - 2026-10-01

- mantle: 絶対パスの/tmpにもemptyDirをマウント by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/7
- mantle: fsGroupを追加してPVC/emptyDirをUID 1000で書き込み可能にする by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/9
- mantle: RailsアプリをGo製REST APIサーバーに置き換え by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/10
- mantle: TerraformでPostgreSQLロール/DBをプロビジョニング by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/11

## [v0.0.1](https://github.com/wsoft-ws/ocf-apps/commits/v0.0.1) - 2026-10-01

- mantleのデプロイ用k8sマニフェストとtagprベースのリリースフローを追加 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/3
- ci: ランナーラベルをwsoft-ws-arc/-dockerからarcに修正 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/4
- git-issue-releaseワークフローを削除 by @taiseiue in https://github.com/wsoft-ws/ocf-apps/pull/6
