# Changelog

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
