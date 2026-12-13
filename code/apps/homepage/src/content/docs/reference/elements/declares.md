---
title: Declares
description: 複数の画面やAppで使う定数、型、処理、画面部品をまとめる場所。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Declaresは、画面や式から名前で呼び出す定義をまとめる場所です。例えば、注文画面と確認画面で同じ送料無料の基準を使うなら、両方の画面から読めるよう、AppのDeclaresで基準額を一か所に定義します。複数のAppで共通に使う定義は、ProjectのCommonに置きます。

## 配置場所と操作

開発ツリーで `Common / Declares` または `App / Declares` を展開し、作りたい定義に応じて次の一覧を開きます。

![StudioでCommonのDeclaresを展開し、Constants、Styles、Types、Functions、Componentsの位置を確認している](/images/reference-common-tree.png)

## 子要素

| 用意したいもの | 開く一覧 |
| --- | --- |
| 送料無料の基準額など、各画面から読む値 | [Constants](/reference/elements/constant/#constants) |
| ボタンの色や余白など、共通で使う見た目 | [Styles](/reference/elements/style/#styles) |
| 注文の状態など、値に使う型 | [Types](/reference/types/#types) |
| 金額の計算など、式から呼ぶ処理 | [Functions](/reference/elements/function/#functions) |
| 繰り返し配置する画面部品 | [Components](/reference/elements/component/#components) |

## 設定項目

Declares自体に設定値はありません。各宣言コンテナから定義を作成します。

## 参照とスコープ

Commonの宣言は共有候補、Appの宣言はそのAppに関連した候補です。RetentionやFunction Procedureなどの局所宣言は、個々のRuntime frameと宣言順に従います。名前解決は配置先に依存します。

## 実行時の動作

Declaresは実行単位ではなく、Runtimeが式・型・画面構成を解決するための定義領域です。

## 最小例

注文を編集するAppと参照するAppの両方でユーザー情報を扱うなら、`Common / Declares / Types` にObject Type `UserProfile` を作ります。それぞれのAppのStateでこの型を選ぶと、同じプロパティを使って値を扱えます。[Object TypeをStateの型に使う手順](/guides/object-type-state/)

## 制約と注意点

- Project全体で全宣言が同一スコープになるわけではありません。
- Declaresの階層は固定の管理構造であり、必要な宣言コンテナを任意に移動・追加する場所ではありません。
- 同名衝突や循環依存などの制約は各宣言Elementの仕様を参照してください。

## 関連項目

- [Common](/reference/elements/common/)、[App](/reference/elements/app/)
- [Constants](/reference/elements/constant/#constants)、[Types](/reference/types/#types)、[Functions](/reference/elements/function/#functions)、[Components](/reference/elements/component/#components)

## 実装照合・バージョン

<ElementReferenceEvidence kind="declares" />
