---
title: Asset Imports
description: Appで利用するアセットを選択します。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Asset Importsで、CommonのAssetsからAppが使うアセットを選択します。

## 配置場所と操作

AppのImports配下に作られます。Modifyで選択を編集します。

## 子要素

選択したアセットの内部IDを保持します。

## 設定項目

Assets欄からファイルまたはフォルダのアセットを選びます。

## 参照とスコープ

インポートはAppごとに設定します。

## 実行時の動作

ファイルは `$asset` から参照でき、フォルダはHTTPサーバーの `staticSource.assetId` で指定できます。

## 最小例

`roles` をインポートし、Effect Actionで `$state.roles = JSON.parse(await $asset.roles.readText())` と指定します。

## 制約と注意点

元のアセットを削除したり内容をクリアしたりすると、BundleのBuildでエラーになります。

## 関連項目

- [Assets](/reference/elements/assets/)
- [Asset](/reference/elements/asset/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="asset-imports" />
