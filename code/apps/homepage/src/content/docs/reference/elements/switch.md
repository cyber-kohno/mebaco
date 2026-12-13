---
title: Switch
description: 一つの値を調べて表示や処理を切り替えるSwitchと、Case・Defaultの設定。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

Switchは、一つの値に対応する表示や処理が決まっているときに使います。例えば、店頭受け取りと宅配で案内を変えたり、送料を選んだりできます。注文額も含めて複数の条件を組み合わせたい場合は[Conditional](/reference/elements/conditional/)を使います。

![受け取り方法のツリー。Switchの下にpickupとcourierのCaseがあり、その後ろにDefaultがある。各分岐の下に案内用のTagとTextを置いている。](/images/control-elements-switch-tree.png)

## 調べる値と分岐を設定する

配置先を右クリックして `Add directive → Switch` を選びます。`Value Type` にString、Number、またはLiteral Unionを指定し、`Expression` にその型の値を返す式を入れます。式は必須で、最大4,000文字です。

### Case

親の `Add case` で追加し、`Value` に一致させたい固定値を入れます。Literal Unionの場合は定義済みの候補から選びます。複数のCaseを置けます。すでにある値を変更するときは、Caseの `Modify` を開きます。

![Update Case画面。受け取り方法のCase値にpickupを設定している。](/images/control-elements-case.png)

### Default

どのCaseにも一致しないときの分岐です。親の `Use default` で追加し、Caseより後ろに一つ置きます。例えば、受け取り方法がまだ選ばれていないときに、選択を促す案内を表示できます。

<span id="最小例"></span>

## 表示を切り替える

`Elements` や子を持てるTagにSwitchを追加し、各CaseやDefaultに表示するTagやTextを置きます。分岐で `Use retention` を使う場合は、その分岐のElementsに置きます。Expressionでは配置先のStateなどを参照できます。

この例ではSwitchの型をStringにし、Expressionを `$state.delivery` に設定します。`pickup` なら店頭受け取り、`courier` なら配送先住所の案内が表示されます。空文字列ならDefaultの案内が表示されます。

![表示用のUpdate Switch画面。Value TypeをStringにし、Expressionで受け取り方法のStateを参照している。](/images/control-elements-switch.png)

## Procedureで処理を切り替える

FunctionのProcedureやその中のBlockにSwitchを追加し、各分岐に宣言、Action、Promise、Transition、Conditional、Switch、Blockなどを置きます。ReturnはFunctionの処理を終えるときに使います。PromiseのThen・Catchの中に置いた分岐ではReturnを使えません。

送料計算のFunction `deliveryFee` では、[送料無料の条件](/reference/elements/conditional/#procedureで処理を切り替える)を確認した後、SwitchでString型の引数 `$args.method` を調べます。

![Procedure内のUpdate Switch画面。受け取り方法の引数$args.methodを調べる設定。](/images/control-elements-procedure-switch.png)

Case `pickup` に `Return 0`、Case `courier` に `Return 500`、Defaultに `Return -1` を置きます。例えば `$fn.deliveryFee(3000, 'courier')` は `500` を返します。[各Caseの下にReturnを置いたProcedureのツリー](/reference/elements/function-procedure/#最小例)

Procedureでは、式は関数呼び出しの文脈で評価され、分岐内の宣言はFunctionのスコープに従います。

## 一致の判定とエラー

- 式とCaseの値は、型と値が一致したときにその分岐が選ばれます。実行・表示するのは選ばれた一つの分岐です。
- 一致するCaseもDefaultもない場合、表示は空になり、ProcedureではSwitchの後の処理へ進みます。
- 有効なCaseの値が重複する場合や、Expression・Caseの値が指定の型に合わない場合はエラーです。数値には有限値、Literal Unionには定義済みの値を使います。
- 無効化されたCaseとDefaultは判定の対象から外れます。

## 関連項目

- [Conditional](/reference/elements/conditional/)
- [Union Type](/reference/elements/union-type/)
- [ProcedureとReturn](/reference/elements/function-procedure/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="switch" />
<ElementReferenceEvidence kind="control-switch" />
<ElementReferenceEvidence kind="case" />
<ElementReferenceEvidence kind="default" />
