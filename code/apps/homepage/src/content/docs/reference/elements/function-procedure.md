---
title: ProcedureとReturn
description: Functionの処理をツリーで組み立て、Returnで結果を呼び出し元へ返す方法。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Procedureは、関数の処理をStudioのツリーで順に組み立てるときに使います。例えば、送料の計算で「送料無料の条件を先に確認し、その後に受け取り方法ごとの送料を選ぶ」という流れを、ツリーでたどれる形にできます。

## 配置場所と操作

Functionの `Implementation` タブでModeを `Procedure` にします。ツリーにできた `Procedure` を右クリックして、処理を `Add statement`、分岐を `Add directive`、変数などの宣言を `Add declare` から追加します。関連する手順をまとめるには `Add block` を使います。

## 子要素

DeclareにはVariable/Function/型宣言、StatementにはAction/Promise/Transition/Return、DirectiveにはConditional/Switch、またBlockを追加できます。実行は上から順です。

## 設定項目

Procedure固有の設定項目はありません。引数・戻り値型・同期/非同期は親FunctionのSignatureと設定で決まります。

## 参照とスコープ

各Function呼び出しで引数とローカルVariableを持つVariableFrameを作ります。Procedure内宣言はそのフレームで評価され、ブロック階層は宣言の集約・可視範囲に影響しますが、Block独自の実行時VariableFrameは作りません。

## 実行時の動作

FunctionRunnerはProcedureの子を順番に実行します。Returnに到達すると後続処理を打ち切ります。Conditional/Switchは選択枝を実行し、Blockは子処理をその場で実行します。Promiseは非同期枝を開始します。完了値はFunctionの宣言戻り値型と照合されます。

## 最小例

Function `deliveryFee` に注文額 `amount` と受け取り方法 `method` を設定し、戻り値を `number` にします。Procedureでは、最初にBlock内のConditionalで宅配かつ5,000円以上かを確認し、条件に合えば `Return 0` で終わります。次のSwitchでは受け取り方法を調べ、店頭受け取りなら0円、通常の宅配なら500円を返します。未対応の方法は `-1` を返します。

![StudioのdeliveryFee FunctionのProcedure。送料無料を判定するBlockと、受け取り方法を比較するSwitchを順に並べている](/images/control-elements-procedure-tree.png)

例えば `$fn.deliveryFee(3000, 'courier')` の結果は `500` です。[Conditionalの設定](/reference/elements/conditional/#procedureで処理を切り替える)・[Switchの設定](/reference/elements/switch/#procedureで処理を切り替える)

## Return

Procedureやその分岐を右クリックし、`Add statement → Return` を選びます。値を返すFunctionでは、Signatureの戻り値型に合う式を設定します。式は最大4,000文字で、その位置で見える引数、State、Variable、Functionなどを参照できます。

送料計算では、送料無料のIfに式 `0` を設定したReturnを置きます。`$fn.deliveryFee(6000, 'courier')` を呼ぶと、その場で `0` を返し、後ろのSwitchは実行されません。

![Update Return画面。送料無料の分岐で式0を設定している。](/images/control-elements-return.png)

空のReturnやReturnに到達しない経路の結果は `undefined` です。値を返すFunctionでは結果が戻り値型と照合され、型が合わなければエラーになります。VoidのFunctionは空のReturnで終了でき、呼び出し結果は `undefined` です。Return式で `await` が必要な場合はFunctionをAsyncにします。PromiseのThen・Catch内ではReturnを使用できません。

## 制約と注意点

- Function Runnerが処理する制御要素はConditional、Switch、Block、Promiseなどで、LoopはProcedureの制御メニュー・実行分岐にありません。
- Procedure自体に戻り値欄はありません。値を返すならFunctionの戻り値型に合うReturnが必要です。
- Promise Then/CatchはFunction本体の同期的な戻り経路とは別に実行され、そこからReturnできません。
- 宣言IDは同じFunctionScope内で重複できません。

## 関連項目

- [Function](/reference/elements/function/)
- [Block](/reference/elements/block/)
- [Conditional（Procedure）](/reference/elements/conditional/#procedureで処理を切り替える)
- [Switch（Procedure）](/reference/elements/switch/#procedureで処理を切り替える)
- [Signature Type](/reference/elements/signature-type/)
- [Promise](/reference/elements/promise/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="function-procedure" />
<ElementReferenceEvidence kind="function-return" />
