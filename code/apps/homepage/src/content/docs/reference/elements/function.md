---
title: Function
description: 引数と戻り値を持つ再利用可能な処理の定義と実行。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Functionは、入力を変えて同じ計算や処理を繰り返したいときに使います。例えば、注文画面と確認画面がそれぞれ数量と単価を渡し、同じFunctionで小計を計算できます。作ったFunctionは `$fn.<Id>(...)` で呼び出します。

## 配置場所と操作

### Functions

`Functions` は再利用する処理の定義をまとめる一覧です。複数のAppで共有する処理は `Common / Declares / Functions` に、そのAppで使う処理は `App / Declares / Functions` に置きます。Retentionなどにも、その範囲で使うFunctionを追加できます。

一覧を右クリックして `Add function` を選びます。作成するFunctionの `Info` で名前、`Signature` で引数と戻り値、`Implementation` で処理の内容を設定します。式からは、そのFunctionのIdを指定して呼び出します。

## 子要素

Code Implementationでは本文を直接記述します。Procedure Implementationでは[Function Procedure](/reference/elements/function-procedure/)が作られ、Variable、Action、条件、Promise、Returnなどを順に組み立てます。

## 設定項目

| 項目 | 内容 |
| --- | --- |
| Id | 1〜32文字のJavaScript識別子。同じ関数スコープの重複名は不可 |
| Signature | Inlineで直接定義するか、Signature Typeを参照 |
| Parameters | 名前とValue Type、Nullable |
| Return Type | 値の型とNullable。未指定ならvoid |
| Async | 非同期Functionにするか |
| Implementation | CodeまたはProcedure |

Functionの署名や実装モードの選択により、編集可能な欄が変わります。参照Signatureを変更すると呼出し側と実装の期待型も変わります。

## 参照とスコープ

Common、所属App、囲むRetention / Function Procedure / Promise分岐などから可視なFunctionを `$fn.<Id>` で呼び出します。ProcedureとReturn式では引数を `$args.<Id>` で参照します。Code Implementationでは引数名を直接使います。

Functionが参照するDefinitionのスコープと、呼出し時に渡されるStateなどの値を区別してください。別Appだけにある関数は直接の候補ではありません。

## 実行時の動作

呼び出しごとに引数の型を確認し、Functionの処理を実行して、戻り値があればその型も確認します。ProcedureはVariable Frameを使い、Procedure内で定義した宣言はその呼び出しに属します。失敗は呼出元へRuntimeエラーとして返ります。

Async FunctionはPromiseを返し、対応する呼出し文脈が結果を待ちます。同期Functionとして呼び出した箇所で非同期Functionを実行できない場合もあります。

## 最小例

`Info` のIdを `calculateSubtotal` にします。`Signature` は `Inline` にして、`quantity` と `unitPrice` を `number` 型の引数として追加します。戻り値も `number` にします。

![StudioのCreate FunctionのSignatureタブ。calculateSubtotalはquantityとunitPriceをnumberで受け取り、numberを返す](/images/type-definitions-function.png)

`Implementation` のModeに `Code` を選び、処理を書きます。

```ts
return quantity * unitPrice;
```

Textの式に `String($fn.calculateSubtotal(2, 3000)) + '円'` を入力すると、「6000円」と表示できます。

## 制約と注意点

- FunctionはUIを描画しません。UIをまとめて再利用する場合はComponentを使います。
- Signature Typeを選ぶだけでは、Function実装や値の実体は生成されません。
- 戻り値型の定義と、Code内のTypeScript変換は別です。Runtimeは引数・戻り値の適合性も確認します。
- Function Procedure内のActionで `return` 文を使ってFunctionから値を返すのではなく、Function Return要素を使います。
- Promiseを返すAsync Functionやawaitは、呼び出し側の文脈にも制約されます。
- FunctionのIdを変更・削除するときは、呼び出している式やコードも確認してください。

## 関連項目

- [Declares](/reference/elements/declares/)
- [Signature Type](/reference/elements/signature-type/)
- [Variable](/reference/elements/variable/)
- [Action](/reference/elements/action/)
- [式・コード](/reference/expressions/)
- [Retention](/reference/elements/retention/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="functions" />
<ElementReferenceEvidence kind="function" />
