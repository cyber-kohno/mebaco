---
title: Elements
description: ComponentやRetention付きのTagで、表示ツリーの根になる場所。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Mebacoでは、画面をTagの親子関係で組み立てます。Component直下のElementsは、その表示ツリーの根です。画面直下に並べるTagはElementsの子にし、枠の中に入れるTagやTextはその枠のTagの子にします。[注文欄の表示ツリーを読む](/concepts/component/#componentの基本構造)

## 配置場所と操作

Componentを作るとElementsが用意されます。画面直下にTagを置くには、Elementsを右クリックして `Add view → Tag` を選びます。[TagやTextを追加する操作](/guides/build-ui/#tagとtextの役割)

子を持てるTagで `Use retention` を選ぶと、そのTagの中にもElementsが作られます。元のTagやTextは、そのElementsの下に移ります。[同じTagの操作前後を見比べる](/concepts/component/#tagの表示内容とretentionを分ける)

## 子要素

ボタンや段落にはTag、その中の文字にはTextを置きます。条件に応じて表示するにはConditional、一覧の項目ごとに表示するにはLoopを使います。選べる子要素は配置先によって変わります。

## 設定項目

Elements自体に設定値はありません。表示内容や属性、イベントは子Elementで編集します。

## 関連項目

- [Component](/reference/elements/component/)、[Tag](/reference/elements/tag/)、[Text](/reference/elements/text/)
- [Conditional](/reference/elements/conditional/)、[Loop](/reference/elements/loop/)、[ComponentとRetention](/concepts/component/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="elements" />
