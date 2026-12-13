---
title: Retention
description: 表示する部分が使う値を準備する場所。変数の参照範囲と評価順。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Retentionは、**その表示部分で使う値や処理を準備する場所**です。例えば、注文欄の小計をここで一度式にしておくと、隣のElementsの中にある金額表示と送料無料の判定から、同じ変数 `$var.subtotal` を使えます。表示を再評価する際に、その表示部分の値が計算されます。[注文欄で同じ計算結果を使う例](/concepts/component/#注文欄で同じ計算結果を使う)

## 配置場所と操作

Componentを作ると、画面全体で使うRetentionがElementsと一緒に用意されます。子を持てるTag、Slot Contentなどでは、`Use retention` でその表示部分にもRetentionとElementsの組を作れます。[Studioのツリーで操作前後を見比べる](/concepts/component/#tagの表示内容とretentionを分ける)

### Use retentionで追加する

注文欄のように、そのTagの内側で使う値をまとめたいときは、子を持てるTagを右クリックし、`Use retention` を選びます。

![Studioで注文欄のdivを右クリックし、Use retentionを選んでいる](/images/order-summary-use-retention-menu.png)

Tagの直下に `Retention` と `Elements` ができます。元の表示要素は順序を保ったまま `Elements` の下に移ります。小計などの変数を追加するときは、`Retention` を右クリックして `Add declare → Variable` を選びます。

![Use retentionの後。注文欄のTagの下にRetentionとElementsが並び、元の表示要素はElementsの下にある](/images/order-summary-after-retention.png)

### Remove retentionで元に戻す

`Use retention` で追加した `Retention` が空のときは、**親のTag**を右クリックして `Remove retention` を選べます。

![Studioで空のRetentionを持つ注文欄のdivを右クリックし、Remove retentionを選んでいる](/images/order-summary-remove-retention-menu.png)

解除すると、そのTagに追加した `Retention` と `Elements` が外れ、表示要素は元の順序でTagの直下に戻ります。この操作の前後で、注文欄の表示は同じです。

![Remove retentionの後。注文欄のdivの直下にh2、p、Conditionalが戻っている](/images/order-summary-after-remove-retention.png)

変数や処理が入っている間は `Remove retention` がメニューに表示されません。例えば `subtotal` を使っている注文欄では、先に `$var.subtotal` を読む式を見直し、Retentionの中を空にしてから解除します。

## 子要素

| メニュー | 追加対象 |
| --- | --- |
| Add declare | Variable、Function、Local component、Style、Object、Union、Signature |
| Add statement | Action、Transition |
| Add directive | 処理用のConditional、Switch |
| Add block | 処理をまとめるBlock |

TagやTextなどの表示内容は、隣のElementsへ置きます。処理用Conditional / Switchは、表示要素のConditional / Switchとは別のkindです。

## 設定項目

Retention自体に編集フィールドはありません。各子要素で名前、式、コード、型などを設定します。変数を作る場合は `Add declare → Variable` でIdとInitialの式を指定します。Mutableオフはconst、オンはletとして扱います。

## 参照とスコープ

Variableは `$var.<Id>` から読みます。同じRetention内では処理順を確認し、参照する変数の宣言を先に置きます。解決後のコンテキストはそのホストのElementsへ渡されます。

子ホストの評価では親の変数を引き継いだ新しいフレームを作ります。子で引き継いだlet変数へ再代入しても、親フレームの値は置き換わりません。これはオブジェクトの深いコピーや、参照先全体の分離を保証する説明ではありません。

可視なローカルComponentやFunctionなどの定義は、対応する参照・名前解決で利用します。ローカルComponentはEntryの直接の候補ではありません。

## 実行時の動作

VariableとActionをツリー順に評価し、処理用分岐では選ばれた枝を評価します。Blockは同じフレーム内で順に展開され、Blockだけで新しい変数スコープを作るわけではありません。無効化された処理はスキップします。

Retention中のStateは読み取り用です。Variableの式、Action、呼び出したFunctionでもStateの更新は禁止されます。一方、Mutableで作ったRetentionのlet変数はActionなどから変更できます。constへの再代入、型不一致、式や処理の失敗は診断され、その表示領域の評価を中断します。

## 制約と注意点

- クリックごとに1回だけ実行する処理の置き場ではありません。再評価で繰り返され得るため、イベントActionと使い分けてください。
- 値を実行中に保持して更新したい場合はState、実行をまたいで保存したい場合はStorageなど、別の仕組みを使います。
- Retention直下の処理は同期評価です。awaitで待つ非同期処理は、対応するイベントActionやEffectなどへ分けてください。
- 任意の副作用がすべて隔離されるセキュリティ境界ではありません。描画準備では値の計算を基本にしてください。

## 関連項目

- [Component](/reference/elements/component/)
- [Value Prop](/reference/elements/value-prop/)
- [State](/reference/elements/state/)
- [Slot Use](/reference/elements/slot-use/)
- [Componentを再利用する](/guides/reuse-components/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="retention" />
