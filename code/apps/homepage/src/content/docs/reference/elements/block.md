---
title: Block
description: 処理や表示ツリーをまとめるためのグループ要素。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Blockは、関係のある手順をひとまとまりにして、長いツリーを読みやすくするために使います。例えば送料計算のProcedureで、送料無料の条件とその結果を「送料無料の判定」としてまとめると、その後の料金選択と見分けやすくなります。

## 配置場所と操作

Procedureやその枝などを右クリックして `Add block` を選びます。Blockの `Modify` で `Label` を付け、Blockの下にまとめたい要素を追加、または移動します。画面の表示要素やRetention内の手順も、配置先に応じてまとめられます。

## 子要素

配置場所に応じた子要素を持ちます。Procedureでは宣言、文、Conditional/Switch、さらにBlockを入れられます。RetentionではVariable、Action、制御構造などを扱います。

## 設定項目

`Label` に、ひとまとまりの内容を示す名前を付けられます。

![StudioのUpdate Block画面。Labelに「送料無料の判定」を設定している](/images/control-elements-block.png)

## 参照とスコープ

Blockは新しいVariableFrameを作りません。FunctionScopeはBlock内のFunction/Variable/型宣言をフレーム宣言として収集するため、単なる見た目のグループと異なり、宣言名は同じフレーム内で重複しないようにします。

## 実行時の動作

FunctionRunnerはBlockの子をその位置で順番に実行し、Returnやエラーがあれば親の実行へ伝播します。RetentionResolverもBlockの子処理を順に解決します。Blockは実行コンテキストを独立させません。

## 最小例

### 表示要素をまとめる

Componentの `Elements` に「一覧の案内」というBlockを作り、見出しのTagと説明文のTagをその下に置きます。ツリーでは、案内に属する見出しと説明文を一緒にたどれます。

![表示側の開発ツリー。Elements直下の「一覧の案内」Blockに、見出しのh2と説明文のpが並び、それぞれにTextがある。](/images/control-elements-view-block-tree.png)

### Procedureの手順をまとめる

送料計算のProcedureにBlockを作り、Labelを「送料無料の判定」にします。Block内にConditionalを置き、宅配で注文額が5,000円以上なら `Return 0` にします。Blockの次に、受け取り方法別のSwitchを置きます。

[送料計算のProcedure全体をツリーで見る](/reference/elements/function-procedure/#最小例)

## 制約と注意点

- Blockによるローカルスコープ隔離はありません。
- Function Procedure内で使う場合、宣言IDの重複は同じFunctionScopeの重複として検出されます。
- 同じBlockでも親が表示ContentかFunction Procedureかで追加できる要素・実行文脈は異なります。

## 関連項目

- [Procedure](/reference/elements/function-procedure/)
- [Retention](/reference/elements/retention/)
- [Variable](/reference/elements/variable/)
- [Conditional（Procedure）](/reference/elements/conditional/#procedureで処理を切り替える)

## 実装照合・バージョン

<ElementReferenceEvidence kind="block" />
