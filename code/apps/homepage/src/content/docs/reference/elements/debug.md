---
title: Debug
description: 開発時に使うResourceのパス、App起動時のLauncher、Runtimeログの出力範囲を設定します。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

Debugは、開発中にアプリをどの条件で起動し、どのログを確認するかを設定する場所です。例えば、開発PCのテキストファイルを読み込む、テスト用の起動引数でAppを開く、調査中の処理だけ詳細なログを出す、といった用途に使います。

| したいこと | 開く設定 |
| --- | --- |
| Resourceに開発PC上のファイル・フォルダーを割り当てる | [Configurations](#configurations)の[Resource Bindings](#resource-bindings) |
| Appを開くときに使うLauncherを決める | [Launch Shortcuts](#launch-shortcuts) |
| ログの量を調整し、特定の処理を詳しく調べる | [Log Settings](#log-settings) |

![開発ツリーのDebugを展開した画面。Configurationsの既定のConfigurationの下にResource bindingsがあり、Debugの直下にはLaunch shortcutsとLogが並んでいる。](/images/reference-debug-tree.png)

## Configurations

`Debug / Configurations` は開発用のパス設定をまとめる一覧です。Project作成時に `Configuration default` が用意されます。名前付きの構成を追加するには一覧を右クリックして `Add configuration` を選びます。

### Configuration

各Configurationは、一組のResource Bindingsを保持します。追加した構成のNameは必須で1〜64文字です。同じ一覧内では一意の名前を付け、`Modify` や `Delete` で管理します。`default` では配下のResource Bindingsを編集します。

通常のPreviewは、一覧の先頭にあるConfigurationのResource Bindingsを読みます。Preview用のパスを設定するときは、その構成を開いてください。

### Resource Bindings

Configurationの下にある `Resource bindings` の `Modify` で、ProjectのResourceごとにOS上の絶対パスを割り当てます。例えば、Text Resourceの `messageFile` に開発用の `message.txt` を指定できます。

![Update Resource Bindings画面。Text ResourceのmessageFileにmessage.txtの絶対パスを設定している。](/images/debug-resource-path-binding.png)

| Resourceの種類 | Pathに指定するもの |
| --- | --- |
| Directory | 既存のフォルダー |
| Text | テキストファイル |
| SQLite | SQLiteファイル。作成を許可する設定では、新規ファイルのパスも指定できる |

Resourceの追加・削除に合わせて一覧が同期されます。各行はResourceの内部IDに対応するため、表示用のIdを変更しても割り当て先は維持されます。開発PCを変更したときは、そのPCで有効な絶対パスを設定してください。未設定や対象の種類が違うパス、アクセスできないパスは起動時の確認やResource操作でエラーになります。

パスを割り当てたあともResourceのアクセス権限やパターン制限が適用されます。配布後に使うパスはClientなどのLaunch Setupで割り当てます。[Resourceの設定と権限](/reference/elements/resources/) · [パスを設定してPreviewで確認する手順](/guides/debug/#resourceの開発パスを設定する)

## Launch Shortcuts

`Debug / Launch shortcuts` の `Modify` で、開発WorkspaceからAppを起動するときに使うLauncherをAppごとに設定します。例えば、`inventory` に「在庫一覧（テスト）」を割り当てると、Workspaceから起動する際に、そのLauncherの起動引数を使えます。

![Update Launch Shortcuts画面。inventoryのShortcut launchに在庫一覧（テスト）を選んでいる。](/images/reference-debug-launch-shortcuts.png)

Launch Argumentsを持つAppでは、そのAppに属するLauncherを選べます。有効な割当てがなければショートカットでの起動時に警告が出ます。Launch ArgumentsがないAppは、設定画面に `Direct launch` と表示されます。割当てはAppとLauncherの内部IDに対応し、削除や変更に合わせて同期されます。

起動引数の値はLauncherで管理し、配布時に含めるLauncherはBundleのTargetsで選びます。[起動引数とLauncher](/reference/elements/launcher/) · [Bundleの設定](/reference/elements/bundle/)

## Log Settings

`Debug / Log` の `Modify` を開きます。通常は `Log level` で全体の出力を調整し、詳しく調べたい要素だけ `Local log levels` でレベルを上書きします。例えば、全体をWarnにしたまま、在庫Appとその配下だけDebugにできます。

![Update Log画面。全体をWarnにし、Local log levelsでNode ID 21とその子孫にDebugを設定している。](/images/reference-debug-log-levels.png)

| 設定 | 動作 |
| --- | --- |
| Log level | 全体の既定レベル。初期値はInfo。Debug、Info、Warn、Error、Offから選ぶ |
| Local log levels / Node ID | レベルを変更したい要素の内部Node IDを、正の整数で指定する |
| Local log levels / Level | 指定した範囲の出力レベル。全体と同じ候補から選ぶ |
| Apply to | `This node only` は指定した要素だけ、`Node and descendants` は要素とその子孫に適用する |

各要素では適用されたレベル以上のメッセージが出力されます。例えばWarnならWarnとErrorを出力し、Offならその範囲の出力を止めます。子孫まで適用するルールは配下に引き継がれ、より内側にルールがあればその範囲で上書きされます。

式やActionでは `$log.debug()`、`$log.info()`、`$log.warn()`、`$log.error()` で出力します。ログ行の日時とレベル、表示されている場合は発生元の `node-<id>` を手がかりに、調べる要素を絞れます。[Runtimeログを確認する手順](/guides/debug/#runtimeログを確認する) · [スクリプトAPI](/reference/script-apis/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="debug" />
<ElementReferenceEvidence kind="debug-configurations" />
<ElementReferenceEvidence kind="debug-configuration" />
<ElementReferenceEvidence kind="debug-resource-bindings" />
<ElementReferenceEvidence kind="debug-launch-shortcuts" />
<ElementReferenceEvidence kind="debug-log" />
