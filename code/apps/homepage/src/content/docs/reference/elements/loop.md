---
title: Loop
description: Countまたは配列に応じて表示内容を繰り返す要素。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Loopは、一覧の項目数に合わせて同じ表示の形を繰り返すときに使います。例えば、検索に一致した果物を1件につき1行表示すると、検索結果が増減しても行数が自動で合います。件数だけを指定して繰り返す場合にはCountを使えます。

## 配置場所と操作

表示先を右クリックして `Add directive → Loop` を選びます。配列を一覧にする場合は `For Each` を選び、`Collection` に配列を返す式を入れます。Loopの下に、1件分のTagやTextを追加します。

## 子要素

1件分のTagやTextはLoopの子として置けます。Loopで `Use retention` を使った場合は、そのLoopのElementsに表示要素を置きます。

## 設定項目

| 項目 | 内容 |
| --- | --- |
| Mode: Count | 数値を返すCount式（最大4,000文字） |
| Mode: For Each | 配列を返すCollection式（最大4,000文字） |
| Item Variable | For Eachの各要素名。JavaScript識別子、1〜32文字 |
| Index Variable | 反復番号の名前。JavaScript識別子、1〜32文字 |

CountではIndex Variableのみ使います。For EachではItemとIndexの識別子は異なる名前にします。

## 参照とスコープ

各反復は親 `$var` の値を基にした反復用VariableFrameを持ちます。For EachのItemとIndexはその反復内でconstとして参照できます。CountのIndexは0始まりです。

## 実行時の動作

Count式は0以上の有限整数である必要があります。For Each式はArrayを返す必要があります。各反復に対する表示Contextを作ってRetentionを描画します。最大反復数は10,000です。

## 最小例

入力に一致した果物の配列をRetentionのVariable `matches` に用意します。Loopの `Mode` を `For Each`、`Collection` の式を `$var.matches`、`Item Variable` を `fruit`、`Index Variable` を `index` にします。

![StudioのUpdate Loop画面。For Eachで$var.matchesを繰り返し、1件をfruitとして扱う設定](/images/searchable-list-loop.png)

一覧の `ul` の下にLoopを置き、Loopの下に1件分の `li` を置きます。その子のTextで `$var.fruit` を読むと、「りんご」で検索した結果の「りんご」「青りんご」が1行ずつ表示されます。[検索付き一覧の手順とPreview](/recipes/searchable-list/)

![一覧の開発ツリー。ulの子にFor EachのLoopがあり、その下に1件分のliと、$var.fruitを表示するTextがある。](/images/control-elements-loop-tree.png)


## 制約と注意点

- 負数、小数、無限大、10,000超のCountはエラーです。
- For EachはArray限定で、10,000項目を超える配列はエラーです。
- Loopは処理を実行するFunction Procedureの制御要素ではありません。ProcedureのAdd directiveにはConditional/Switchのみがあり、FunctionRunnerにLoop処理分岐はありません。
- 大きな配列を表示すると描画負荷が高くなります。表示件数を制限してください。

## 関連項目

- [Retention](/reference/elements/retention/)
- [Variable](/reference/elements/variable/)
- [Conditional（表示）](/reference/elements/conditional/)
- [Function](/reference/elements/function/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="loop" />
