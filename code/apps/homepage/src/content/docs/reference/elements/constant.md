---
title: Constant
description: AppやCommonで利用する式から計算された定数。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Constantは、同じ基準額や設定値を複数の画面・式で使うときに定義します。例えば、注文画面と確認画面で同じ送料無料の基準を参照すれば、基準額を変えるときに一か所の編集で済みます。値は起動時に式から求め、`$const.<Id>` で読みます。

## 配置場所と操作

### Constants

`Constants` は定数の定義をまとめる一覧です。複数のAppで共有する定数は `Common / Declares / Constants` に、そのAppで使う定数は `App / Declares / Constants` に置きます。同じ参照範囲では、定数ごとに一意のIdを使います。

一覧を右クリックして `Add constant` を選びます。型や値の式は、作成した子のConstantごとに設定します。既存の定数を変更・削除するときは、対象を右クリックして `Modify` または `Delete` を選びます。

## 子要素

子要素はありません。値の式をConstant自身に設定します。

## 設定項目

| 項目 | 内容 |
| --- | --- |
| Id | 1〜32文字の大文字スネークケース。英大文字で始まり、英大文字・数字・アンダースコアを使う |
| Specify Value Type | オフは式から型を推論、オンはValue Typeを明示 |
| Initial | 必須の式 |

## 参照とスコープ

Commonで定義したConstantはAppから参照できます。Appで定義した値はそのAppの式で使います。Constant式は `$const` を参照できますが、評価は定義順です。後に定義したConstantは、先行する式の評価時点ではまだ解決されていません。

## 実行時の動作

App起動時に可視なConstantを順に評価します。式の評価に失敗した項目はエラーとして記録され、その項目に有効値は設定されません。成功した値は `$const` 名前空間から読みます。

## 最小例

注文AppのConstantsで `Add constant` を選び、Idを `FREE_SHIPPING_THRESHOLD` にします。`Specify Value Type` をオンにして `number` を選び、Initialに式 `5000` を入力します。

![StudioのCreate Constant画面。FREE_SHIPPING_THRESHOLDにnumber型と式5000を設定している](/images/type-definitions-constant.png)

小計をState `subtotal` に持つ画面では、送料無料の案内を出すIfの条件を次のように設定できます。

```ts
$state.subtotal >= $const.FREE_SHIPPING_THRESHOLD
```

小計が5,000円以上になると案内が表示されます。

## 制約と注意点

- ConstantはProject編集時の文字列置換ではなく、Runtimeで式を評価する値です。
- 参照するConstantは、定義順で先に評価されるよう並べます。
- 型の明示は式エディターの入力支援に使われます。現行Constant Runtimeは評価結果への明示型チェックをしていません。
- Constantの外側の名前空間は読み取り専用です。Object値の全階層が深く凍結されることまでは保証しません。
- 改名・削除時は式での参照を確認してください。削除前に確認ダイアログが出る場合があります。

## 関連項目

- [Declares](/reference/elements/declares/)
- [型システム](/reference/types/)
- [式・コード](/reference/expressions/)
- [App](/reference/elements/app/)
- [State](/reference/elements/state/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="constants" />
<ElementReferenceEvidence kind="constant" />
