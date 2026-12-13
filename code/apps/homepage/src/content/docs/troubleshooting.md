---
title: トラブルシューティング
description: インストール、編集、実行、保存、配布で困ったときの調べ方。
---

## Preview起動時に「リソースのパスを確認してください」と出る

### 症状と原因を確認する

[ResourceとStorageのテキスト読み込み例](/guides/resources-storage/)で、`text-reader` を実行したときの例です。警告に `messageFile — 未設定` と表示された場合、AppにImportした `messageFile` に対し、起動に使うDebug構成の `Path` が空欄です。

![Studioの起動時警告。「リソースのパスを確認してください」に「messageFile — 未設定」と表示されている](/images/debug-resource-path-warning.png)

### パスを設定して起動し直す

1. 警告の「キャンセル」を押します。端末が開いたままなら `Esc` で閉じます。
2. 開発ツリーで `Debug / Configurations / Configuration default / Resource bindings` を右クリックし、`Modify` を選びます。`messageFile` の `Path` に `message.txt` の絶対パスをファイル名まで入力し、「更新（Update）」を押します。複数の構成がある場合は `Configurations` の先頭を確認してください。

   ![StudioのUpdate Resource Bindings画面。messageFileのPathにmessage.txtの絶対パスを入力している](/images/debug-resource-path-binding.png)

3. `text-reader` を選択して `T → run → Enter` を実行します。警告が出ずにPreviewが開いたら「読み込む」を押し、`message.txt` の内容が表示されることを確認します。

   ![パス設定後のStudio Preview。「読み込む」ボタンの下に「週末の営業時間は10時から17時です。」が表示されている](/images/debug-resource-preview.png)

### 解消しないときに確認すること

警告が続く場合は、`Path` がファイル名まで入力されていることと、その場所に `message.txt` があることを確認します。問い合わせるときは、警告に出たResource名と状態、使用したDebug構成名を控えておくと、どの設定を見直すか特定しやすくなります。

## その他の症状

- Studioが起動しない、またはOSの警告が表示される
- Projectを保存・読込できない
- 要素を配置できない、または設定項目が無効になる
- 式の名前解決や型検証に失敗する
- PreviewでRuntime Errorが発生する
- BundleをClientにインストール・更新できない

公開版では、エラー文言をコードから収集し、検索可能な索引へ追加します。
