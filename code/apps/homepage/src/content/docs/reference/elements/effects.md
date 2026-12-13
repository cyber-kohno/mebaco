---
title: Effects
description: 画面が開いたときや、値が変わったときに自動で行う処理を登録する場所。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Effectsは、値の変化や画面が開くことをきっかけに、自動実行したい処理を登録する一覧です。例えば検索画面では、カテゴリが切り替わるたびに検索欄を空にするEffectを、検索語を持つAppのStoreに置きます。

## 配置場所と操作

Appの `Store` またはComponentの `Local store` で `Effects` を右クリックし、`Add effect` を選びます。追加したEffectごとに、何を監視するかと、何を実行するかを設定します。

![StudioのAppのStoreでEffectsを右クリックし、Add effectを選んでいる](/images/values-actions-effects-menu.png)

## 子要素

0個以上の`effect`を持ちます。

## 設定項目

Effects自体に設定はありません。Comment、Dependencies、Action Scriptは各Effect内で指定します。

## 参照とスコープ

Effectは所属するApp／Component RuntimeのStateや許可された式コンテキストを参照します。依存式は変更監視の対象を定めます。

## 実行時の動作

Runtime Effect RunnerはEffectを監視し、初回mount時にActionを実行し、Dependencyが変わったときにも再実行します。Action Scriptはawaitを許可する入力欄です。

## 最小例

検索画面の `Store / Effects` に、カテゴリが変わったら検索欄を空にするEffectを1件追加します。Dependenciesを `$state.category` にすると、入力欄を編集して `query` が変わっても、カテゴリが同じ間はリセットされません。[DependenciesとActionの設定画面](/reference/elements/effect/#最小例)

## 制約と注意点

- Effectは副作用を実行するため、State更新が依存式の変更を引き起こし連続実行にならないか確認してください。
- Dependency未設定時はmount時のみの動作です。
- 非同期Actionで同一Effectが再実行された場合の競合を考慮し、古い結果を採用しない設計にしてください。

## 関連項目

- [Store](/reference/elements/store/)、[Effect](/reference/elements/effect/)
- [State](/reference/elements/state/)、[Action](/reference/elements/action/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="effects" />
