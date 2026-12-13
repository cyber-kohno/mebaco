---
title: Storage
description: アプリの設定を次回の起動まで保存するKey Valueの定義、Appへの登録、読み書きと保存範囲。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## Storageでできること

Storageは、前回選んだ並び順や表示列など、アプリが次回の起動でも使う値を保存する仕組みです。開発ツリーの `Common / Storage` に、保存したい項目を **Key Value** として並べます。実行中の画面に反映する値は[State](/reference/elements/state/)に持たせ、必要なタイミングでStorageから読み込みます。

| 設定・実行の段階 | 決めること |
| --- | --- |
| `Common / Storage` の Key Value | 何を、どの型と初期値で保存するか |
| Appの `Import / Storage Imports` | そのAppから使える項目はどれか |
| 開発Project・配布Packageなどの実行環境 | 保存値をどの範囲で保持・共有するか |

## Key Value

`Common / Storage` を右クリックし、`Add key value` を選びます。既存の項目は `Modify` で編集できます。例えば、一覧の並び順を覚えておく項目なら、Idを `inventorySortOrder`、Value Typeを `string`、Initialを固定値 `name` にします。

| 項目 | 内容 |
| --- | --- |
| Id | コードの `$storage.keyValue.<id>` で使う、Storage内で一意の識別子。1〜32文字 |
| Value Type | 保存する値の型。Object、Array、Unionの構成要素にも保存可能な型を使う。Signature型は選択対象外 |
| Nullable | Value Typeで設定する `null` の許容 |
| Initial | 保存値がないときに `get()` が使う固定値、または型の既定値 |

Storageは定義をまとめるコンテナです。型や初期値などは、子のKey Valueごとに設定します。Key Valueに子要素はありません。項目を削除する際は、Storage Importsなどからの構造上の参照があれば削除が止まり、式に参照がある場合は確認が表示されます。[値の型と既定値](/reference/types/)

## 使うAppに登録する

対象Appの `Import / Storage Imports` を右クリックして `Modify` を選び、使うKey Valueを追加します。例えば `inventorySortOrder` を登録すると、そのAppのコードから `$storage.keyValue.inventorySortOrder` を使えます。ほかのAppでも利用する場合は、そのAppにも同じ項目を登録します。[Storage Importsの設定とBuild時の検証](/reference/elements/imports/#storage-imports)

<span id="実行時の動作"></span>

## 値を読み書きする

| API | 動作 |
| --- | --- |
| `get()` | 保存済みの値を返す。保存値がなければ、Initialから値を作成して保存し、その値を返す |
| `set(value)` | 渡した値をJSONに変換し、その項目の保存値として記録する |

どちらも非同期のAPIです。保存値がある場合、Initialを変更してもその値は維持されます。保存する値はJSON互換である必要があり、`undefined`、BigInt、Function、Symbol、循環参照、NaNやInfinityを含む値はエラーになります。

例えば、画面を開いたときのEffectで、保存した並び順を文字列のState `sortOrder` に読み込みます。

```ts
$state.sortOrder = await $storage.keyValue.inventorySortOrder.get()
```

並び順を変えるボタンでは、`set()` が完了したあとで表示用のStateを更新します。Storageの保存値そのものは画面の更新を通知しないため、Textや一覧はStateを参照するようにします。

```ts
await $storage.keyValue.inventorySortOrder.set('updated')
$state.sortOrder = 'updated'
```

操作画面の設定と、Previewを開き直して復元を確認する手順は、[ResourceとStorageの使い方ガイド](/guides/resources-storage/#storageを使う)にあります。

<span id="参照とスコープ"></span>

## 保存値が共有される範囲

値の保存先は実行環境で決まります。同じ保存範囲で、同じKey Valueを登録しているAppは値を共有します。

| 実行環境 | 保存範囲 |
| --- | --- |
| Previewなどの開発実行 | Projectの内部IDごと。保存値はOSのアプリデータ領域に置かれる |
| Clientで配布Packageを実行 | Bundleの内部IDごと。保存値はClientのパッケージ用データ領域に置かれる |
| Windows実行ファイルから起動 | そのBundleの実行ファイル用データフォルダーに保存される |

Projectファイルや配布用Bundleに含まれるのはKey Valueの定義です。開発中に保存した値は開発用の保存範囲に残り、配布先では配布先の保存値またはInitialが使われます。[保存形式とBundle](/reference/project-files/)

### Idや型を変更するとき

設定画面のIdはコードで参照する名前です。保存キーにはKey Value作成時の内部Storage IDが使われ、`Modify` で参照名を変更しても内部IDは維持されます。既存コードの参照名を更新してください。同じ項目の型を変えると保存済みの値と型が合わなくなることがあるため、必要に応じて値を移行します。

## 関連項目

- [Storage Imports](/reference/elements/imports/#storage-imports)
- [State](/reference/elements/state/)
- [スクリプトAPI](/reference/script-apis/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="storage" />
<ElementReferenceEvidence kind="key-value" />
