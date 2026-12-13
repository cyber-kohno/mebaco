---
title: Signature Type
description: 関数が何を受け取り、何を返すかを名前付きの型として共有する方法。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Signature Typeは、複数の関数に同じ引数と戻り値の型を使わせたいときに使います。例えば、画面ごとに金額の書式が違っても、どの整形関数も「数値を一つ受け取り、文字列を返す」と決めておけば、呼び出し側で同じように扱えます。Callbackを受け取る場所でも、そのCallbackに求める入出力の型を指定できます。

## 配置場所と操作

[`Types` の追加メニュー](/reference/types/#types)で `Add signature` を選びます。既存の定義は、右クリックして `Modify` で編集します。

## 設定項目

| 項目 | 内容 |
| --- | --- |
| Id | 型の名前。[名前と参照範囲のルール](/reference/types/#定義場所と選べる範囲) |
| Parameters | 引数名、Value Type、Nullableを順に定義 |
| Return Type | 戻り値のValue TypeとNullable。未指定ならvoid |
| Async | 非同期Functionかを指定。戻り値型をPromiseで包む |

引数名はFunction内のコードから参照する識別子です。引数一覧や戻り値に選ぶ型は現在の型スコープで利用可能である必要があります。

## 最小例

Typesを右クリックして `Add signature` を選び、Idを `PriceFormatter` にします。`Add Parameter` で `amount` を追加し、型を `number` にします。ツリーの戻り値の行を選び、`Void` をオフにして戻り値を `string` にします。

![StudioのCreate Signature Type画面。PriceFormatterはnumber型のamountを受け取り、stringを返す](/images/type-definitions-signature.png)

## Functionで使う

Functionの `Signature` タブで、Modeを `Refer` にして `PriceFormatter` を選びます。例えば `formatPrice` では、`PriceFormatter` の引数 `amount` と戻り値 `string` がそのまま使われます。

![Create FunctionのSignatureタブ。ModeでReferを選び、SignatureにPriceFormatterを指定すると、引数と戻り値の型が表示される。](/images/reference-type-signature-refer.png)

実際の整形処理はFunctionの `Implementation` に設定し、呼び出す側は `$fn.formatPrice(...)` を使います。Callbackとして渡す関数の値にも、対応する設定欄でSignature Typeを指定できます。[Functionの実装モードと呼び出し](/reference/elements/function/)

## 制約と注意点

- Signature TypeのParameterは名前と型を持ち、optional引数の設定はありません。nullableはnull許可で、省略可能とは異なります。
- Asyncは戻り値にPromiseを反映します。実際にどこでawaitできるかは、その値を使う入力欄やFunctionの実行文脈にも依存します。
- 引数や戻り値の型を変えた場合、Callbackなどの割当て先のコードも確認してください。
- 参照されているSignature Typeは通常の削除メニューが出ない場合があります。

## 関連項目

- [型システム](/reference/types/)
- [Object Type](/reference/elements/object-type/)
- [Union Type](/reference/elements/union-type/)
- [式・コード](/reference/expressions/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="signature-type" />
