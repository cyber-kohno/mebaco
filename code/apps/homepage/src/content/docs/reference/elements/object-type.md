---
title: Object Type
description: 複数の項目を一つの値として扱い、その構造をStateやPropsで使う方法。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Object Typeは、ひとまとまりのデータにどんな項目が必要かを決める型です。例えば、ユーザー情報に「名前」を必ず含めたいときに `UserProfile` を定義しておくと、プロフィール画面のStateや、ユーザー情報を受け取る部品のPropsで同じ形を指定できます。

## 配置場所と操作

[`Types` の追加メニュー](/reference/types/#types)で `Add object` を選びます。既存の定義は、右クリックして `Modify` で編集します。

## 設定項目

| 表示名 | 内容 |
| --- | --- |
| Id | 型の名前。[名前と参照範囲のルール](/reference/types/#定義場所と選べる範囲) |
| Properties | プロパティ名、Value Type、Optional、Nullableを設定する。名前は式で参照できる識別子を使う |
| Base Objects | 既存のObject Typeから引き継ぐプロパティを指定する |

## 最小例

`Types` の `Add object` でIdを `UserProfile` にし、`Add Property` で `name` を追加します。`Value Type` を `string` にし、`Optional` と `Nullable` をオフにすると、`name` が必須の文字列になります。

![StudioのCreate Object Type画面。UserProfileに必須のstringプロパティnameを定義している](/images/object-type-profile-definition.png)

プロフィールを保持するStateや、プロフィールを受け取るPropsの型に `UserProfile` を使えます。Stateで型を選び、名前を画面に表示する操作は[Object TypeをStateの型に使う](/guides/object-type-state/)にあります。

## OptionalとNullable

`Optional` はプロパティの省略を許し、`Nullable` はプロパティの値に `null` を許します。例えば、連絡先の `email` をOptionalにすると、メールアドレスの項目自体を省略できます。Nullableにすると、項目を用意して値に `null` を入れられます。型の既定値では、Optionalな項目は省略し、必須でNullableな項目には `null` が入ります。[型の既定値](/reference/types/#type-default)

## 継承

複数の型で同じプロパティを使う場合は、Propertiesのツリーで `Object Root` を選び、`Base Objects` に継承元を追加します。例えば `ContactProfile` のBase Objectsに `UserProfile` を選び、`email` を追加すると、`UserProfile` の `name` と、連絡先用の `email` を使えます。

![Update Object Type画面。ContactProfileのBase ObjectsにUserProfileを選び、Propertiesのツリーにemailがある。](/images/reference-type-object-inheritance.png)

複数の継承元を選ぶ場合も、引き継いだプロパティと追加したプロパティの名前は一意にします。継承元のプロパティを同じ名前で再定義した場合や、継承が循環する場合は検証エラーになります。定義を変更した場合は、StateやPropsなど既存の利用先も確認してください。[実行時の検証範囲](/reference/types/#互換性の読み方)

## 関連項目

- [Object TypeをStateの型に使う](/guides/object-type-state/)
- [型システム](/reference/types/)
- [Union Type](/reference/elements/union-type/)
- [Signature Type](/reference/elements/signature-type/)
- [Value Prop](/reference/elements/value-prop/)
- [State](/reference/elements/state/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="object-type" />
