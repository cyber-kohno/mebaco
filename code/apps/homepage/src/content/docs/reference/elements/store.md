---
title: Store
description: App全体や個々の画面部品で使うStateとEffectの置き場所。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Storeは、操作に応じて変わる値と、その変化などに応じて実行する処理をまとめる場所です。App内の複数の場所で使う値はAppの `Store` に置きます。部品を複数並べて、それぞれの開閉状態などを個別に持たせるときは、Componentの `Local store` に置きます。

## 配置場所と操作

Appを作ると `Store` が、Componentを作ると `Local store` ができます。値を持たせるには `States` を右クリックして `Add state`、値の変化などをきっかけに処理するには `Effects` を右クリックして `Add effect` を選びます。

![StudioのAppのStore。Statesにcategoryとqueryがあり、Effectsにカテゴリ切替で検索欄を空に戻すEffectがある](/images/values-actions-store.png)

## 子要素

[States](/reference/elements/state/#states)と[Effects](/reference/elements/effects/)を持ちます。StatesはState定義、Effectsは依存変化に応じた副作用定義をまとめます。

## 設定項目

Store自体の編集可能な値はありません。State／Effectの詳細は個別要素で設定します。

## 参照とスコープ

App StoreのStateとComponent StoreのStateは同一ではありません。Component StateはそのComponentのRuntime instanceやRetention構成に結び付きます。参照できる状態は所属先とStateScopeに従います。

## 実行時の動作

Storeは単体実行されません。App／Component RuntimeがStatesを初期化し、Effectsを動かします。

## 最小例

検索画面では、Appの `Store / States` に `category` と `query` を置き、カテゴリの切替に合わせて検索欄を空にする処理を `Store / Effects` に置きます。画面内の「詳細」を開くかどうかは、`Main / Local store / States` に `boolean` 型の `isOpen` を置いて覚えます。初期値を型の既定値にすると `false` で始まり、詳細ボタンのActionで `$state.isOpen = !$state.isOpen;` とすれば開閉を切り替えられます。

![StudioのMainのLocal store。StatesのisOpenはbooleanで、初期値には型の既定値を使っている](/images/values-actions-local-store.png)

## 制約と注意点

- Storeの見た目上の近さは、すべての式欄からの可視性を意味しません。
- App StateとComponent Stateの寿命・保持は別途確認します。
- Persistentなデータが必要な場合、StateではなくStorageを検討します。

## 関連項目

- [Stateの設定・更新・再描画](/reference/elements/state/)
- [Effects](/reference/elements/effects/)、[Effect](/reference/elements/effect/)
- [ComponentとRetention](/concepts/component/)、[Storage](/reference/elements/storage/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="store" />
