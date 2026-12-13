---
title: 型システム
description: Value Typeの選び方、名前付きの型を作る場所、配列・既定値・Nullableの共通ルール。
---

import ElementReferenceEvidence from '../../../components/ElementReferenceEvidence.astro';

このページでは、State、Props、Variable、Functionの引数や戻り値で、扱いたい値に合う型をどう選ぶかを説明します。名前付きの型を作る場所と、型が候補に出る範囲も確認できます。

## 型を選ぶ

| 扱いたい値 | 選ぶ型 | 例 |
| --- | --- | --- |
| 文字、数値、真偽 | `string`、`number`、`boolean` | タイトル、個数、表示するかどうか |
| 決まった文字列や数値のうち一つ | `Literal Union`。複数の欄で同じ候補を使うなら[名前付きのUnion Type](/reference/elements/union-type/#literal-union) | 注文状態の `draft` または `confirmed` |
| 複数の項目を持つデータ | [Object Type](/reference/elements/object-type/)を定義し、`Object` から選ぶ。プロパティなど対応する欄で、その場で形を定義するなら `Object (inline)` | `name` を含む `UserProfile` |
| 異なる形のObjectのうち一つ | `Object` で複数のObject Typeを選ぶ。同じ候補を使い回すなら[Object Union](/reference/elements/union-type/#object-union)を定義し、`Union` から選ぶ | `UserProfile` または `TeamProfile` |
| 関数の値や、関数間で共有する引数・戻り値の型 | [Signature Type](/reference/elements/signature-type/) | 数値を受け取り、整形した文字列を返す関数 |

一覧を扱いたい場合は、1件分の型を選んでから [Array Depth](#配列既定値nullable) を設定します。実際に選べる型は設定欄によって異なります。例えば、StorageのKey ValueではSignatureを使えません。

## 型定義の配置

### Types

`Types` は、名前付きのObject Type、Union Type、Signature Typeをまとめる一覧です。開発ツリーの `Common / Declares / Types` または `App / Declares / Types` を右クリックし、作りたい型のメニューを選びます。

![開発ツリーのTypesを右クリックした画面。Add object、Add union、Add signatureが並んでいる。](/images/type-definitions-menu.png)

| メニュー | 設定の詳細 |
| --- | --- |
| `Add object` | [Object Typeのプロパティと継承](/reference/elements/object-type/) |
| `Add union` | [Union Typeの候補](/reference/elements/union-type/) |
| `Add signature` | [Signature Typeの引数と戻り値](/reference/elements/signature-type/) |

### 定義場所と選べる範囲

| 定義場所 | 型を利用できる範囲 |
| --- | --- |
| `Common / Declares / Types` | 複数のAppで共有 |
| `App / Declares / Types` | そのAppの中。ほかのAppで共用するときはCommonに置く |
| Retention、Function Procedure、Promiseの分岐などの `Add declare` | その宣言が見えるローカルな範囲 |

型のIdは1〜32文字で、英大文字から始め、英字・数字を使います。同じ場所から参照できる名前付きの型には、一意のIdを付けます。候補に型が出ない場合は、先に定義場所と、設定欄が対応する型を確認してください。

### 設定欄で型を選ぶ

定義したObject Typeは、使う側の `Value Type` で `Object` を選び、`Object Types` で指定します。例えば、State `profile` に `UserProfile` を選ぶと、その型に沿ったプロフィールを保持できます。

![Stateの設定画面。Value TypeをObjectにし、Object TypesでUserProfileを選んでいる。Array Depthは0で、Nullableはオフになっている。](/images/object-type-profile-state.png)

名前付きのUnionは `Value Type / Union`、Signatureは対応する欄の `Value Type / Signature` で選びます。Functionが参照するSignatureの設定は[Signature Type](/reference/elements/signature-type/#functionで使う)を参照してください。Stateに型を設定し、初期値を画面に出す手順は[Object TypeをStateの型に使う](/guides/object-type-state/)にあります。

## 配列、既定値、Nullable

### 配列とNullable

`Array Depth` は0〜32で指定します。0は単体、1は配列、2は配列の配列です。例えば、`UserProfile` を選んでDepthを1にすると、プロフィールの一覧 `UserProfile[]` になります。

`Nullable` は、その値に `null` を許す設定です。Stateなどの共通のValue Type画面では、`Object` を選び、Array Depthが0のときに表示されます。Object Typeのプロパティには、[OptionalとNullable](/reference/elements/object-type/#optionalとnullable)を別々に指定する設定があります。

### Type default

`Type default` を選ぶと、入力した式や固定値の代わりに型から既定値を作ります。

| 型・設定 | 型の既定値 |
| --- | --- |
| `Nullable` が有効 | `null` |
| 配列 | 空配列 `[]` |
| 通常のstring / number / boolean | 空文字列 / `0` / `false` |
| Literal Union | 最初の候補値 |
| Object TypeやインラインObject | 必須プロパティの既定値からObjectを組み立てる。Optionalな項目は省略する |
| 複数のObject参照やObject Union | 最初の候補のObject Typeに従う |
| Signature Type | 宣言された戻り値型の既定値を返す関数 |

`Type default` を使えるか、固定値や式で値を指定できるかは設定欄で決まります。[StateのInitial](/reference/elements/state/#設定項目) · [Value PropのDefault Value](/reference/elements/value-prop/#設定項目)

## 互換性の読み方

式エディターでは、宣言した型と入力欄の期待型を使って補完や診断を行います。実行時にどこまで適合性を確認するかは利用先によって異なります。例えばPropsでは、値が有限数値か、配列か、Objectか、nullを許すかなどを確認します。配列の中身やObjectの各プロパティを含む検査の範囲は、利用先の仕様を参照してください。[式・コード](/reference/expressions/) · [Value Prop](/reference/elements/value-prop/) · [State](/reference/elements/state/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="types" />
