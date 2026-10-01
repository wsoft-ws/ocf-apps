Release {{.NextVersion}}

## リリース内容
PRの動作確認ができたらチェックしてください。

### ステージング環境
<!-- tagpr-checklist-stg:start -->
<!-- tagpr-checklist-stg:end -->

### 本番環境
<!-- tagpr-checklist-prod:start -->
<!-- tagpr-checklist-prod:end -->

## リリース手順
- リリース担当がこのPRに自分をassignする
- テストがすべて通っているか見ましょう。全部緑ならOK
- Discordで連絡
  ```
  これのリリース作業をはじめます: <!-- release-pr-url -->
  PRをマージするのはしばらく待ってください。 @here
  ```

- このPRをマージする
  - (`マイグレーション`ラベルが付いていても、DBマイグレーションはPod起動時の`db:prepare`で自動適用されるので手動操作は不要)
- ステージング環境にリリースされたら、動作確認を依頼する。
  ```
  リリースして良いか(スケジュールや調整など済んでいるか)を確認して、ステージング環境で動作確認して上記の「ステージング環境」チェックリストにチェックを入れてください @here
  ステージング環境: https://ocf-stg-mantle.wsoft.ws/
  ```

- 上記の「ステージング環境」チェックリストがすべてチェックされたことを確認する
- [wsoft-ws/ocf-release](https://github.com/wsoft-ws/ocf-release)にPRが建つのでマージする
- ArgoCDにデプロイされるのを待つ
- 本番環境で動作確認を依頼する
  ```
  本番環境で動作確認して上記の「本番環境」チェックリストにチェックを入れてください @here
  本番環境: https://ocf-mantle.wsoft.ws/
  ```

- 上記の「本番環境」チェックリストがすべてチェックされたことを確認する
- リリース完了を報告
  ```
  リリースしました @here
  ```
