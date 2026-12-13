---
title: Import
description: Appから利用するResource・Storage・Assetと遷移先を選ぶImport設定。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

Appの `Import` では、そのAppが使うResource、Storageの項目、AssetをProject内の定義から選びます。複数のAppで同じ定義を使う場合は、それぞれのAppのImportに登録します。画面遷移先のAppは、同じ場所にある[Transitions](/reference/elements/transitions/)で選びます。

## 共通の設定手順

Appを追加すると、直下に `Import` と、その子の `Transitions`、`Resource Imports`、`Asset Imports`、`Storage Imports` が用意されます。Importはこれらの設定をまとめる場所です。

1. Appの `Import` を開き、登録したい種類を右クリックして `Modify` を選びます。
2. 一覧の `Add` から、Appで使う項目を選びます。登録する項目がない場合は一覧を空にできます。
3. 「更新（Update）」を押すと、そのAppを実行したときに登録済みの項目を使えます。

各一覧が保持するのは定義への参照です。参照は定義の内部IDで保持し、コードでは設定画面のIdを使います。定義のIdを変更した場合は、古いIdを使っている式やコードを見直してください。

## Resource Imports

`Resources` 欄ではDirectory、Text、SQLite Resourceを選びます。登録すると、例えばDirectory Resourceの `workspace` を `$resource.workspace` から参照できます。操作できる範囲はResourceのAccess設定とOSの権限で決まり、実際に開くファイルやフォルダーは実行環境でパスを割り当てます。[Resourceの定義・権限・パス設定](/reference/elements/resources/#共通設定)

## Storage Imports

`Storage` 欄ではKey Valueを選びます。例えば、並び順の項目 `inventorySortOrder` を登録すると、`$storage.keyValue.inventorySortOrder` の `get()` と `set(value)` を使えます。値を共有するには、複数のAppが同じ項目を登録していて、実行環境で同じ保存範囲を使う必要があります。Importの一覧から項目を外しても、保存済みの値は残ります。[Storageの読み書きと保存範囲](/reference/elements/storage/)

## Asset Imports

`Assets` 欄ではFileまたはFolderのAssetを選びます。Fileは `$asset.<id>` から参照します。例えば `logo` を登録すると、画像の `src` に `$asset.logo.url` を指定できます。Folderを配信するときは、ローカルHTTPサーバの `staticSource.assetId` にAssetのIdを指定します。ComponentやStyleも、実行中のAppに登録したAssetを参照します。[Assetの取り込みと利用例](/reference/elements/assets/)

## 配布時の扱い

BundleのBuildでは、配布対象AppのImportを確認し、登録先の定義が見つからない場合はエラーを表示します。

| Import | Build・配布時の扱い |
| --- | --- |
| Resource Imports | 登録したResourceの定義を収録する。配布後に利用する実ファイルのパスは、起動時に割り当てる |
| Storage Imports | 登録したKey Valueの定義があるかを検証する。配布後の保存値は配布先の保存領域に作られる |
| Asset Imports | 登録したAssetの定義と取り込んだ内容を収録する。内容が空のAssetが登録されている場合もBuildエラーになる |

## 関連項目

- [App](/reference/elements/app/)、[Transitions](/reference/elements/transitions/)
- [Bundleの配布範囲](/reference/elements/bundle/#参照とスコープ)
- [ResourceとStorageの使い方ガイド](/guides/resources-storage/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="imports" />
<ElementReferenceEvidence kind="resource-imports" />
<ElementReferenceEvidence kind="storage-imports" />
<ElementReferenceEvidence kind="asset-imports" />
