---
title: Promise
description: Function Procedureで非同期処理を始め、ThenとCatchで結果を扱う方法。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

Promiseは、ファイルやデータを取得した後に、結果に応じた処理を行うときに使います。例えば、出荷予定を取得できたら画面に表示し、取得に失敗したら案内を出します。取得する式をPromise、成功後の処理をThen、失敗時の処理をCatchに置きます。

![loadEstimateのProcedureツリー。Promiseの下にThenとCatchが並び、それぞれにActionがある。](/images/control-elements-promise-tree.png)

## Promiseを設定する

FunctionのProcedureなどを右クリックして `Add statement → Promise` を選びます。作成時にThenが付き、失敗時の処理が必要なら親のPromiseで `Use catch` を選びます。枝の下には宣言、Action、Promise、Transition、Conditional、Switch、Blockなどを置けます。ReturnはFunction本体の処理を終えるために使います。Then・Catch内には追加できません。

| 項目 | 内容 |
| --- | --- |
| Result | 結果を使わない場合はVoid、Thenで結果を受け取る場合はValue |
| Result Id | Valueの場合にThenで結果を参照する名前。1〜32文字の識別子 |
| Value Type | Valueの場合に解決値が満たす型 |
| Promise | Promiseを返す必須の式。最大4,000文字 |

式はFunctionの呼び出し文脈で同期的に評価されます。非同期処理は、そこで返したPromiseが完了してから続きます。枝内の宣言はFunctionのスコープ規則に従います。呼び出し元の後続処理が、ThenやCatchの完了を待つことを前提にせず組み立てます。

## 最小例

戻り値なしのProcedure Function `loadEstimate` に、boolean型の引数 `fail` を用意します。ResultをValue、Result Idを `estimate`、Value Typeをstringにし、次の式を設定します。通信なしで成功と失敗を試せます。

```ts
$args.fail
  ? Promise.reject(new Error('見積もりを取得できませんでした'))
  : Promise.resolve('出荷予定: 金曜日')
```

![Update Promise画面。結果名をestimate、型をstringに設定し、failで成功と失敗を切り替える式を入れている。](/images/control-elements-promise.png)

Appにstring型のState `estimateMessage` を作り、Textの式で `$state.estimateMessage` を読みます。ボタンのActionから `$fn.loadEstimate(false)` を呼ぶとThen、`$fn.loadEstimate(true)` を呼ぶとCatchへ進みます。各分岐のActionで表示用のStateを更新します。

### Then

Promiseが解決すると、Then内の処理を順に実行します。ResultがValueの場合は、解決値がValue Typeに適合してから処理が始まり、その枝の中で `$var.<Result Id>` を参照できます。Voidの場合はThenで作業だけを行います。

出荷予定の例ではThenを右クリックし、`Add statement → Action` で受け取った結果を表示用のStateに代入します。

```ts
$state.estimateMessage = $var.estimate;
```

![Thenの下のAction設定。受け取った$var.estimateを表示用Stateに代入している。](/images/control-elements-then-action.png)

### Catch

Promiseが拒否された場合に実行する任意の分岐です。親のPromiseで `Use catch` を選び、Catchの `Modify` で `Error Id` に1〜32文字のJavaScript識別子を指定します。拒否時に渡された値を、その分岐内の `$var.<Error Id>` から参照できます。

![Update Promise Catch画面。拒否時の値を受け取るError Idにerrorを設定している。](/images/control-elements-catch.png)

出荷予定の例ではError Idを `error` にし、Catchの下のActionに次のコードを置きます。

```ts
$state.estimateMessage = $var.error instanceof Error
  ? $var.error.message
  : '見積もりを取得できませんでした';
```

## エラーと非同期処理

- Promise欄はPromiseを返す式を受け付けます。式の評価エラーや、解決値の型がValue Typeに合わない場合はエラーになります。
- Catchを置かずにPromiseが拒否されると、失敗が報告されます。ThenやCatchで実行した処理自体の失敗も報告されます。
- 枝内の処理で `await` を使う場合は、親のFunctionをAsyncにしたうえで、各入力欄で許可されているかを確認してください。

## 関連項目

- [Function](/reference/elements/function/)
- [ProcedureとReturn](/reference/elements/function-procedure/)
- [Action](/reference/elements/action/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="promise" />
<ElementReferenceEvidence kind="promise-then" />
<ElementReferenceEvidence kind="promise-catch" />
