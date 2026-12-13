---
title: Union Type
description: 注文状態など、値として選べる候補を名前付きの型にまとめる方法。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Union Typeは、取り得る値がいくつかに決まっているときに使います。例えば注文状態が「下書き」と「確定済み」の2つなら、型に `draft` と `confirmed` を登録して、Stateや引数で同じ候補を使えます。値そのものを候補にする場合はLiteral Union、既存のObject Typeのうちどれかを受け取る場合はObject Unionを選びます。

## 配置場所と操作

[`Types` の追加メニュー](/reference/types/#types)で `Add union` を選びます。既存の定義は、右クリックして `Modify` で編集します。

## 設定項目

| 項目 | 内容 |
| --- | --- |
| Id | 型の名前。[名前と参照範囲のルール](/reference/types/#定義場所と選べる範囲) |
| Union Type | `Literal` または `Object` を選ぶ |
| Literal Union | stringまたはnumberの値候補を1つ以上設定 |
| Object Union | 既存のObject Typeを1つ以上選択 |

各候補は重複できません。空の候補一覧や、現在のスコープにないObject Typeは無効です。

<span id="最小例"></span>

## Literal Union

Typesを右クリックして `Add union` を選び、Idを `OrderStatus` にします。`Union Type` を `Literal`、`Value Type` を `string` にします。`Literals` で `draft` と `confirmed` を一件ずつ入力し、`Add Literal` で登録します。

![StudioのCreate Union Type画面。OrderStatusの文字列候補にdraftとconfirmedを登録している](/images/type-definitions-union.png)

Stateの `Value Type` で `Union` を選ぶと `OrderStatus` を指定できます。最初の候補を初期値に使う場合は `Type default` を選びます。[型の既定値](/reference/types/#type-default) · [Stateの設定項目](/reference/elements/state/#設定項目)

## Object Union

異なる形のデータを同じStateやPropsで受け取る場合は、`Union Type` を `Object` にし、`Objects` に既存のObject Typeを追加します。たとえば `ViewerProfile` に `UserProfile` と `TeamProfile` を登録すると、個人かチームのどちらかのプロフィールを受け取る型として共有できます。

![Create Union Type画面。ViewerProfileのUnion TypeをObjectにし、ObjectsにUserProfileとTeamProfileを選んでいる。](/images/reference-type-object-union.png)

## 制約と注意点

- Literal Unionはstringまたはnumberです。boolean候補を登録する形式ではありません。
- Object Unionの候補はObject Typeです。インラインObjectを直接候補として登録するものではありません。
- Union Typeを変更しても、利用箇所の保存値が常に自動で新しい候補へ変換される保証はありません。
- 参照されているUnion Typeは通常の削除メニューが出ない場合があります。

## 関連項目

- [型システム](/reference/types/)
- [Object Type](/reference/elements/object-type/)
- [Signature Type](/reference/elements/signature-type/)
- [Value Prop](/reference/elements/value-prop/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="union-type" />
