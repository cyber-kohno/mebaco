---
title: Assets
description: プロジェクトに取り込んだ静的データを管理します。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Assetsはプロジェクトで共有するアセットのコンテナです。

## 配置場所と操作

Common配下に作られます。右クリックメニューから `Add Asset` を選びます。

## 子要素

複数のAssetを置けます。

## 設定項目

各AssetでID、タイプ、取り込む内容を設定します。

## 参照とスコープ

Appごとに、ここから利用するアセットをAsset Importsで選びます。

## 実行時の動作

ファイル本体は `.mbc` に保存され、配布時には対象AppがインポートしたアセットがBundleに含まれます。

## 最小例

`dist` を `web-app` というFolder Assetに取り込み、AppのAsset Importsで選択します。

## 制約と注意点

フォルダの取り込みでは相対パスの階層を保持します。

## 関連項目

- [Asset](/reference/elements/asset/)
- [Asset Imports](/reference/elements/asset-imports/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="assets" />
