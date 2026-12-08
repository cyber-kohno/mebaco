---
title: Asset
description: ファイルやフォルダの静的データをプロジェクトに取り込みます。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Assetはファイルまたはフォルダのスナップショットです。元のファイルを編集した場合は、Assetの内容を取り込み直します。

## 配置場所と操作

CommonのAssetsから `Add Asset` を選びます。アップロード後にファイルやフォルダを変更する場合は、表示名の左にある削除ボタンで内容をクリアし、取り込み直します。

## 子要素

フォルダの階層はアセットの内容として保持します。

## 設定項目

Idは式から参照する名前です。内容が空のときにFileまたはFolderを選べます。取り込み後は名前とSHA-256を表示し、内容を削除するまで種別を固定します。

## 参照とスコープ

利用するAppのAsset Importsで選択します。ComponentやStyleも、実行中のAppがインポートしたアセットを参照します。

## 実行時の動作

ファイルの `url` は同期で取得でき、`readText()` はPromiseでテキストを返します。フォルダはHTTPサーバーの `staticSource` で配信します。

## 最小例

画像を `icon` として登録し、`img` の `src` に式 `$asset.icon.url` を設定します。Styleの `background-image` の式には `` `url("${$asset.icon.url}")` `` を指定できます。

## 制約と注意点

- `readText()` は既定でUTF-8を使い、デコードできない内容はエラーを返します。
- BundleのBuildには、インポートしたアセットの内容が必要です。

## 関連項目

- [Assets](/reference/elements/assets/)
- [Asset Imports](/reference/elements/asset-imports/)
- [HTTPサーバー](/reference/http-server/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="asset" />
