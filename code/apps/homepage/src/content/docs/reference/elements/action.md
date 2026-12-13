---
title: Action
description: イベントやProcedure、Retention内で実行する処理文。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Actionは、クリックや入力をきっかけに値を更新したり、処理の途中でログを残したりするときに使います。例えば、Counterのボタンに「回数を1増やす」処理を設定できます。Function Procedureでは、複数の処理を順に組み立てる中の一手順としてActionを置けます。

## 配置場所と操作

Tagに操作を設定する場合は、Tagを右クリックして `Modify` を選び、`Attribute` タブの `Add Event` を使います。イベント名を入力し、`TypeScript Action` にそのときの処理を書きます。

RetentionやFunctionの `Procedure` では、右クリックして `Add statement → Action` を選びます。例えば画面を開く手順の前にActionを置き、`$log.info('設定を開く');` で操作を記録できます。[Runtimeログを確認する手順](/guides/debug/#runtimeログを確認する)

![StudioのCreate Action画面。設定を開く操作を記録するコードを入力している](/images/values-actions-action.png)

## 子要素

子要素はありません。処理コードはAction欄に入力します。

## 設定項目

| 項目 | 内容 |
| --- | --- |
| Comment | 任意のコメント。最大64文字 |
| Action | TypeScriptのコード。最大8,000文字 |

## 参照とスコープ

Actionのコードは置き場所に応じたState、Props、Variable、Functionなどの参照を使います。イベントActionでは `$event` や、利用可能な場合に `$system`、`$resource`、`$storage`、`$transition` を利用します。どの名前が補完されるかは式エディターで確認してください。

## 実行時の動作

TagイベントのActionは非同期処理として実行され、Stateの書き込みを許可する文脈で動きます。Function ProcedureではFunctionの同期・非同期設定に従います。Retention内のActionは表示準備の処理なので同期実行され、Stateは読み取り専用です。

処理失敗はエラーとして報告されます。イベント途中でStateを更新した後にActionが失敗しても、そのState更新全体を自動で巻き戻す契約ではありません。

## 最小例

Counterの `button` にイベント名 `click` を追加し、次のコードを `TypeScript Action` に指定します。`count` を表示するTextは、ボタンを押すたびに増えた値を表示します。

```ts
$state.count += 1;
```

![StudioのTagのAttributeタブ。clickイベントのTypeScript Actionでcountを1増やしている](/images/first-project-click-action.png)

[Stateを作ってボタンで更新する通し手順](/guides/state-and-actions/)

## 制約と注意点

- 表示値を作る欄には式、複数の処理や更新にはActionを使います。
- `await` が使えるかは配置先とFunctionのAsync設定によります。どのActionでも使えるとは限りません。
- Functionを返す場合は、Action内のreturnではなくProcedureのFunction Return要素を使用します。
- Retention内のActionは描画の再評価で繰り返し実行される可能性があり、クリック時に一度だけ行いたい処理には適しません。
- 無効化されたActionはRuntimeでスキップされます。

## 関連項目

- [ツリー要素の無効化](/reference/disable-elements/)
- [State](/reference/elements/state/)
- [Function](/reference/elements/function/)
- [Retention](/reference/elements/retention/)
- [Effect](/reference/elements/effect/)
- [式・コード](/reference/expressions/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="action" />
