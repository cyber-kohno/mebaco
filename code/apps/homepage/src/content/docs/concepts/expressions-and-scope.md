---
title: 式とスコープ
description: 固定値・式・コードの違いと、配置場所ごとの値の見え方を説明します。
---

Mebacoの入力欄は、固定値・式・コードのいずれかを受け取ります。式は値を計算し、Actionは処理を実行します。入力モードと配置場所の両方で、使える参照名やStateの更新可否が決まります。

## 値を入力する3つの方法

| 方法 | 例 | 向いている場面 |
| --- | --- | --- |
| 固定値 | string欄に `こんにちは` | 変化しない文言や初期値 |
| 式 | `$props.title + 'さん'` | StateやPropsから表示値・入力値を計算 |
| コード | `$state.count += 1;` | イベントに応じた更新、複数の処理 |

固定値欄では、入力した文字列を欄の型に合わせて値に変換します。式欄ではTypeScriptの式として書くので、文字列リテラルには引用符を付けます。Stateを更新する処理はイベントActionに置きます。

### Counterで固定値と式を見比べる

[最初のProject](/start/first-project/)のCounterは、ボタンのラベルと数値の表示に、それぞれTextを使います。

- **ボタンのラベル**は固定値モードで `+1` と入力します。ボタンを何回押してもラベルは「+1」のままです。
- **数値の表示**は `p` の子のTextで `Use formula` を押し、`String($state.count)` を入力します。`count` の現在値を `String(...)` で文字列に変換するので、ボタンを押すと表示が `0` から `1` に変わります。

固定値モードに `String($state.count)` を入力した場合は、その文字列がそのまま画面に表示されます。

## スコープとは

スコープは、ある式から利用できる名前と値の範囲です。同じ `$var` でも、Retention、Function、Loop、Promiseのどこに置かれたかで見える変数が異なります。

| 参照 | 値が決まる範囲 |
| --- | --- |
| `$state` | 所属AppとComponent、呼出し元から引き継いだState |
| `$props` | 現在表示中のComponentまたはSlotが受け取ったProps |
| `$var` | Retentionで宣言済みのVariableや、Loop / Promise分岐で導入される値 |
| `$launch` | 所属Appの起動引数 |
| `$const` | 可視なConstant宣言 |
| `$fn` | 可視範囲のMebaco Function |
| `$args` | 現在のFunctionのArguments |
| `$param`, `$local` | Style内のParameterとローカルVariable |

ResourceやStorage、Event、App遷移などの参照もありますが、利用はAction / CodeやImportなどの条件に左右されます。詳細と例は[式・コードリファレンス](/reference/expressions/)を参照してください。

### CounterのTextから `count` を参照する

`count` は `Main / Store / States` に定義した、MainのローカルStateです。`p` の子のTextは `Main / Elements` の配下にあるので、式から `$state.count` を読めます。同じApp内でも、`Main` と並んで定義された別のComponentのTextを編集すると、`Main` の `count` は補完候補に入りません。App内のComponentで共有するStateには、App直下の `Store / States` を使えます。

Counterの `p` の子にあるTextを右クリックして `Modify` を選び、式欄を開きます。式を `String($state.co)` とし、カーソルを `co` の直後に置いて `Ctrl+Space` を押すと、補完候補に `count` が表示されます。候補を確定すると `String($state.count)` になります。

![StudioのCounterの式エディター。$state.coの入力位置で、MainのStateであるcountが補完候補に表示されている](/images/counter-formula-state-completion.png)

## 順序と子スコープ

RetentionのVariableは宣言順に見えるようになります。先に宣言した値は後続の式で使えます。Blockだけでは別スコープにならず、その中のVariableも同じ逐次評価の範囲へ加わります。

LoopのItem・Index、PromiseのThenの結果、Catchのエラー値は、その分岐の内側で使います。別の分岐や後続の外側へ同じ名前があるとは限りません。要素を移動したら補完と診断を確認してください。

```text
Retention
├─ Variable: captionText = $props.title + 'の内容'
└─ Elements
   └─ Text: $var.captionText
```

## 型検査とRuntime

StudioはProjectの型定義・参照スコープ・入力欄の期待型から、式エディターの補完や診断を作ります。たとえば `String($state.coutn)` と打ち間違えると、`coutn` に赤い波線が付きます。そこにポインターを合わせると、`coutn` というプロパティが存在しないという診断が表示されます。`count` に直し、式欄のエラー表示が消えたことを確認してから更新します。

![StudioのCounterの式エディター。入力を誤ったcoutnに赤い波線が付き、その名前が存在しないという診断が表示されている](/images/counter-formula-state-diagnostic.png)

Runtimeは式を実行する前にTypeScriptの構文変換を行いますが、その変換が型検査の代わりになるわけではありません。実行時にも検査する値や、失敗時の動作は各要素によって異なります。

Retentionでは描画の再評価時にVariableなどを解決します。描画・RetentionのStateは読み取り用です。クリックへの応答のようにStateを書き換える処理は、対応するActionへ置きます。

## 次に読む

- [式・コード](/reference/expressions/): 参照名、入力欄ごとの注意、診断とRuntime。
- [型システム](/reference/types/): Value Type、配列、Object・Union・Signature Type。
- [Retention](/reference/elements/retention/): 宣言順と描画評価。
- [State](/reference/elements/state/): Stateの初期化・更新・寿命。
- [Componentを再利用する](/guides/reuse-components/): PropsとSlotのスコープを試す。
