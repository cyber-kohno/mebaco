---
title: デバッグする
description: Debug設定、Resource Binding、ログを使って動作を調べます。
---

DebugはProject内のPreviewやWorkspace起動を助けます。Resourceの開発パス、起動引数を持つAppのショートカット、Runtimeログを順番に設定します。Debug設定は配布先Clientには引き継がれません。

## Resourceの開発パスを設定する

### 1. 起動時の警告でResourceを特定する

[ResourceとStorage](/guides/resources-storage/)の `text-reader` を使います。`messageFile` がAppにImportされていて、Debugでパスが空欄の状態から始めます。パスを設定済みのサンプルで再現する場合は、`Resource bindings` の `messageFile` の `Path` を空欄にして更新します。

`text-reader` を選択し、`T → run → Enter` でPreviewを起動します。「リソースのパスを確認してください」に `messageFile — 未設定` と出たら、確認するのは `messageFile` のパスです。「キャンセル」を押し、端末が開いたままなら `Esc` で閉じます。

![Studioの起動時警告。「リソースのパスを確認してください」に「messageFile — 未設定」と表示されている](/images/debug-resource-path-warning.png)

### 2. Debugで実ファイルのパスを設定する

開発ツリーの `Debug / Configurations / Configuration default / Resource bindings` を右クリックし、`Modify` を選びます。`messageFile` の `Path` が空欄であることを確認し、保存した `message.txt` の絶対パスをファイル名まで入力して「更新（Update）」を押します。

![StudioのUpdate Resource Bindings画面。messageFileのPathにmessage.txtの絶対パスを入力している](/images/debug-resource-path-binding.png)

`default` はProject作成時に用意され、名前の変更や削除はできません。通常のPreviewは `Configurations` の先頭にある構成のパスを使います。複数の構成がある場合は、先頭の構成に設定してください。Directory Resourceではルートフォルダー、SQLite ResourceではSQLiteファイルを指定します。

### 3. Previewで読み込みを確認する

`text-reader` を選び直し、再び `T → run → Enter` を実行します。警告が出ずにPreviewが開いたら「読み込む」を押します。「未読み込み」が `message.txt` の内容に変われば復旧です。

![パス設定後のStudio Preview。「読み込む」ボタンの下に「週末の営業時間は10時から17時です。」が表示されている](/images/debug-resource-preview.png)

## WorkspaceからAppを起動する

AppにLaunch Argumentsがある場合、Debug > Launch ShortcutsでAppと対応するLauncherを割り当てます。WorkspaceのショートカットからPreviewを開始するとき、Launcherの引数Bindingが使われます。ショートカットは配布BundleのLauncher選択やClientの起動設定とは別のものです。

設定候補にLauncherが出ない、または起動時にエラーになる場合は、Launcherの対象Appと引数Bindingを確認します。

## ランチャー一覧から起動する

Projectを開いた状態で、開発タブ上部の「ランチャー（Launchers）」を押すと、開発ツリーと並列のランチャー一覧画面に切り替わります。登録したLauncherの名前・Id・対象Appを確認し、検索して選択したLauncherを「起動（Launch）」から実行できます。AppやEntryの設定が不足しているLauncherも一覧に表示されます。

レコードは行全体をクリックして選択でき、選択済みの行を再クリックすると選択を解除します。キーボードではLauncherのボタンにフォーカスし、EnterまたはSpaceで選択・解除できます。

起動時は未保存の編集内容を含む現在のProjectを使い、Launcherの引数Bindingと既存のDebug Resource Bindingを参照します。Build・Release・ClientへのInstallは不要です。Storageは既存Previewと同じProject単位の開発用保存領域を使います。

アプリは同じMebacoウィンドウ内の専用実行画面に表示されます。固定ヘッダーの「アプリを終了」からランチャー一覧へ戻ると、検索条件と選択状態が復元されます。「開発ツリー（Tree）」で編集画面に戻れます。

## Runtimeログを確認する

Debug > LogでLevelを設定し、Preview中に式からログを出します。

```ts
$log.debug('debug detail')
$log.info('loaded')
$log.warn('unexpected value')
$log.error('operation failed')
```

Log levelは既定の最低出力レベルです。WarnではWarnとErrorが出ます。Local log levelsを設定すると、調べたい要素の出力レベルを個別に変えられます。ログに表示されたレベル・日時・Node IDを手がかりに、該当する要素の式や入力値を調べます。[Log Settingsの設定項目](/reference/elements/debug/#log-settings)

## Clientとは別設定

Debug Resource BindingはStudioでの開発用です。配布後はClientにPackageをインストールし、Launch SetupでLauncherを選び、Resourceのパスを設定します。配布手順は[アプリを配布する](/guides/distribute/)を参照してください。

## 関連リファレンス

- [Debug](/reference/elements/debug/)
- [Resource Bindings](/reference/elements/debug/#resource-bindings)、[Launch Shortcuts](/reference/elements/debug/#launch-shortcuts)、[Log Settings](/reference/elements/debug/#log-settings)
