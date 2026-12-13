---
title: Variable
description: RetentionやFunctionの中で、途中の計算結果に名前を付けて使う方法。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Variableは、表示の準備や処理の途中で得た結果に名前を付けるために使います。例えば、検索欄へ入力された文字はStateに持ち、前後の空白を除いた検索語をVariableにすると、検索条件の表示や絞り込みで同じ式を使い回せます。

## 配置場所と操作

Retention、Function Procedure、Promise Then / CatchなどVariableを追加できる範囲で、右クリックの `Add declare → Variable` を使います。Variableの右クリックで `Modify`、`Delete` ができます。Styleの一部ローカルVariableではMutableを選べません。

## 子要素

子要素はありません。Initialの式をVariable自身に設定します。

## 設定項目

| 項目 | 内容 |
| --- | --- |
| Id | 1〜32文字のJavaScript識別子。予約語と同じフレームの重複名は不可 |
| Mutable | オフは`const`、オンは`let` |
| Specify Value Type | オフは式から型を推論、オンはValue Typeを明示 |
| Initial | 必須の式。Functionのasync条件などに従いawaitを使える欄もある |

明示型では、Variableを作るときに評価値の型を検査します。`const` / `let`の選択は再代入可否であり、Object内容を深く不変にする設定ではありません。

## 参照とスコープ

`$var.<Id>` で読み書きします。Retentionでは前に宣言したVariableが後続の兄弟へ見えます。BlockはRetentionやFunction内の逐次スコープを区切りません。子Content Hostでは親のVariableを引き継いだ別フレームが作られる場合があります。

Loop Item / Index、Promise Thenの結果、Catchのエラーも局所的に `$var` へ加わります。宣言位置や分岐の外へ自動で漏れるものではありません。

## 実行時の動作

Retentionは表示領域を準備するたびVariable式を評価します。描画を伴う再評価で値も再計算されるため、Variableは実行をまたぐ保存領域ではありません。Function ProcedureのVariableはFunctionの呼び出しごとに作るフレームに属します。

明示したValue TypeはVariableの初期評価時に確認されます。`const`への再代入、宣言済みでない名前、型不適合、式エラーは診断になります。推論型と、その後の値に対する完全なRuntime検証を同一視しないでください。

## 最小例

検索欄の入力を文字列のState `query` に反映する画面で、`Main / Retention` を右クリックして `Add declare → Variable` を選びます。Idを `normalizedQuery` にし、`Mutable` と `Specify Value Type` はオフのまま、`Initial` に次の式を入れます。

```ts
$state.query.trim()
```

![StudioのCreate Variable画面。normalizedQueryのInitialに$state.query.trim()を設定している](/images/values-actions-variable.png)

MainのTextに `'検索条件: ' + $var.normalizedQuery` を設定します。前後に空白を付けて「ノート」と入力しても、表示は「検索条件: ノート」になります。[検索欄とStateをつなぐ手順](/recipes/searchable-list/)

## 制約と注意点

- 同じフレームで同じIdを再宣言できません。移動・改名時は式参照も確認します。
- `const`は再代入不可、`let`は再代入可能です。Variableの値を新しく計算したい場合は宣言の再評価を理解したうえで使います。
- 子ホストが引き継いだletを更新しても、親フレームの値そのものは置き換わりません。
- Stateと異なり、Variableの変更自体は画面更新通知を発生させません。
- StyleローカルVariableではMutableを利用できない箇所があります。

## 関連項目

- [Retention](/reference/elements/retention/)
- [Function](/reference/elements/function/)
- [State](/reference/elements/state/)
- [式・コード](/reference/expressions/)
- [型システム](/reference/types/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="variable" />
