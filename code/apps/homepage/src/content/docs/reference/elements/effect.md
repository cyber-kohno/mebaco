---
title: Effect
description: 画面を開いたときや、監視する値が変わったときに処理を実行する方法。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Effectは、画面が開いたときや、指定した値が変わったときに自動で処理を実行します。例えば、カテゴリを切り替える操作が複数あっても、カテゴリの値を監視するEffectを一つ作れば、そのたびに前のカテゴリの検索語を消せます。

## 配置場所と操作

Appの `Store / Effects` またはComponentの `Local store / Effects` を右クリックして `Add effect` を選びます。`Info` タブの `Dependencies` に監視する式を追加し、`Action` タブに実行するコードを書きます。既存のEffectは右クリックの `Modify` で編集できます。

## 子要素

子要素はありません。Dependency式の一覧とActionコードをEffect自身に設定します。

## 設定項目

| 項目 | 内容 |
| --- | --- |
| Comment | 任意のコメント。最大64文字 |
| Dependencies | 変化を監視する式の一覧。各式は値を返す |
| Action | 実行するコード。最大8,000文字、awaitを利用できる |

Dependencyを空にすると、初回表示時に実行するEffectになります。依存式を複数指定すると、いずれかの値が変わったときに再実行します。

## 参照とスコープ

Dependency式とActionはEffectの所有AppまたはComponentで見えるState、Props、Variable、Functionなどを使います。依存式は読み取り文脈で評価し、Effect ActionはStateを更新できる文脈で実行します。

## 実行時の動作

Effectの表示ホストがMountされた後、Dependency式の結果を評価します。初回は必ず実行対象になり、その後は各結果を前回値と比較します。Actionが実行中に依存値が変わると、以前の実行をAbort Signalで中断し、改めて実行します。

Effect Actionには `$effect.signal` があり、非同期処理の中止を伝えるのに使えます。Abort後はStateへの書き込みが無視されるため、非同期APIにも可能な範囲でSignalを渡してください。

## 最小例

カテゴリを表す文字列のState `category` と、検索欄の文字列を持つState `query` を作ります。Effectの `Info` タブで `Dependencies` の `Add` を押し、次の式を登録します。

```ts
$state.category
```

![StudioのCreate EffectのInfoタブ。Dependenciesに$state.categoryを設定している](/images/values-actions-effect-dependencies.png)

`Action` タブで検索語を空にする処理を設定します。

```ts
$state.query = '';
```

![StudioのCreate EffectのActionタブ。queryに空文字列を設定している](/images/values-actions-effect-code.png)

検索欄の `value` 属性には式 `$state.query` を設定し、`input` イベントで入力値をそのStateに戻します。例えば、カテゴリのボタンで `$state.category = 'stationery';` として別のカテゴリに切り替えると、Effectが実行されて検索欄が空になります。画面を開いた直後にも同じActionが実行されます。

## 制約と注意点

- Dependencyの値が変わるたびに再実行されます。同じEffectが依存Stateを更新する場合は、更新ループに注意してください。
- 無限に近い連続更新を検出するとEffect実行が停止されます。
- Dependency式は値の同一性で比較されます。Objectの同じ参照を返したまま内部だけ変更する場合、変更の通知として扱われないことがあります。
- Abortは非同期処理が即座に停止する保証ではありません。API側もAbort Signalを扱い、古い結果を採用しないようにしてください。
- Effectの表示ホストが破棄されると、実行中処理へ中止を通知します。
- Effect ActionのState変更は失敗時に全て自動でロールバックされる契約ではありません。

## 関連項目

- [State](/reference/elements/state/)
- [Action](/reference/elements/action/)
- [Function](/reference/elements/function/)
- [Retention](/reference/elements/retention/)
- [式・コード](/reference/expressions/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="effect" />
