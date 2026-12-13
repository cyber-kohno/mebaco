---
title: Conditional
description: 条件を順に調べて表示や処理を切り替えるConditionalと、If・Else If・Elseの設定。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

Conditionalは、複数の条件を上から調べ、最初に成立した分岐の表示や処理を選ぶ要素です。例えば、在庫数に応じて案内を変えたり、送料計算の途中で送料無料の条件を確認したりできます。一つの値を固定の候補と照合する場合は[Switch](/reference/elements/switch/)を使います。

![在庫案内のツリー。Conditionalの下にIf、Else If、Elseが順に並び、それぞれに案内用のTagとTextがある。](/images/control-elements-stock-tree.png)

## 条件を並べる

配置先を右クリックして `Add directive → Conditional` を選びます。作成時にIfが付き、親のConditionalからElse IfとElseを追加できます。条件式はIfとElse Ifの `Modify / Condition` で設定します。最大4,000文字で、真偽値を返す式が必要です。

### If

最初に調べる条件です。初期値は `true` です。在庫が0個のときだけ「在庫切れ」を表示するなら、Conditionを `$state.stock === 0` にします。

![Update If画面。Conditionで在庫数が0かどうかを判定している。](/images/control-elements-if.png)

### Else If

先行する条件が成立しなかった場合に調べる条件です。親の `Add else if` で増やせます。初期値は `false` で、既存のElseがある場合はその手前に追加されます。在庫の例では `$state.stock <= 3` を指定すると、最初のIfを通過した1〜3個の場合に「残りわずか」が選ばれます。

### Else

先行する条件がすべて成立しなかった場合の分岐です。親で `Use else` を選び、最後に一つ置きます。在庫の例ではこの中に「在庫あり」のTextを置きます。

<span id="最小例"></span>

## 表示を切り替える

`Elements` や子を持てるTagからConditionalを追加し、各分岐にTagやTextを置きます。分岐で `Use retention` を使う場合は、表示要素をその分岐のElementsに置きます。条件は配置先から見えるState、Props、Variable、Functionなどを使って判定します。選ばれた分岐のRetentionもその表示文脈で評価されます。

すべての条件が偽でElseがない場合は、Conditionalの場所に何も表示されません。

## Procedureで処理を切り替える

Functionの `Implementation` を `Procedure` にし、Procedureやその中のBlockにConditionalを追加します。各分岐にはVariable、Function、Action、Promise、Transition、別のConditionalやSwitch、Blockなどを置けます。ReturnはFunctionの処理を終えるときに使います。PromiseのThen・Catchの中に置いた分岐ではReturnを使えません。

送料を返すFunction `deliveryFee` では、注文額 `amount` と受け取り方法 `method` を引数にし、IfのConditionに次の式を指定します。

```ts
$args.amount >= 5000 && $args.method === 'courier'
```

![Procedure内のUpdate If画面。注文額と受け取り方法から送料無料の条件を判定している。](/images/control-elements-procedure-if.png)

Ifの中に `Return 0` を置きます。条件が成立すると送料を0円としてFunctionを終了し、成立しなければ後続の[受け取り方法別のSwitch](/reference/elements/switch/#procedureで処理を切り替える)に進みます。[送料計算のProcedure全体](/reference/elements/function-procedure/#最小例)

Procedureでは、条件式は関数呼び出しの文脈で評価され、分岐内の宣言はFunctionのスコープに従います。条件の評価や分岐内の処理に失敗すると、関数呼び出しはエラーになります。

## 判定順とエラー

親Conditionalは有効な分岐を上から調べます。最初に真となった条件、または最後のElseを選びます。複数の条件が成立し得る場合は、先に適用したい条件を上に置きます。条件式の評価に失敗した場合や、真偽値以外を返した場合は実行時エラーになります。

## 関連項目

- [Switch](/reference/elements/switch/)
- [Retention](/reference/elements/retention/)
- [ProcedureとReturn](/reference/elements/function-procedure/)
- [検索付き一覧のレシピ](/recipes/searchable-list/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="conditional" />
<ElementReferenceEvidence kind="control-conditional" />
<ElementReferenceEvidence kind="if" />
<ElementReferenceEvidence kind="else-if" />
<ElementReferenceEvidence kind="else" />
