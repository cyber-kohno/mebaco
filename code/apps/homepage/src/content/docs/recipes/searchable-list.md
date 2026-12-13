---
title: 検索欄付きの一覧を作る
description: 検索欄の入力をStateに保存し、LoopとConditionalで結果と該当なしの案内を表示します。
---

入力するたびに表示が変わる果物一覧を作ります。最初は4件すべてが表示されます。「りんご」で検索すると2件に絞られ、「ぶどう」で検索すると該当なしの案内が表示されます。

## 1. Appと検索語のStateを作る

1. 新規Projectで `Apps` を右クリックして `Add app` を選び、Idを `fruit-search` にします。Main Componentの自動生成では「はい」を選びます。[最初のProject](/start/first-project/)と同じ手順です。
2. `Main / Store / States` を右クリックして `Add state` を選びます。Idを `query`、Value Typeを `string` にします。Initialは `Type default` のまま作成します。実行開始時の `query` は空文字列です。
3. `Main / Elements` に `Add view → Tag` で `div` を追加します。その `div` の下に `h1` と `input` を並べ、`h1` の子に固定値 `果物一覧` のTextを追加します。
4. [Styleを適用する](/guides/style-app/)の手順で `search-page` というStyleを作り、`font-size` に `16px`、`padding` に `20px` を設定します。このStyleを `div` に適用します。

## 2. 入力をStateに反映する

`input` のTagを右クリックし、`Modify` で `Attribute` タブを開きます。`Add Attribute` で次の3行を追加し、値は固定値で入力します。

| 属性 | 固定値 |
| --- | --- |
| `type` | `text` |
| `placeholder` | `果物を検索` |
| `aria-label` | `果物を検索` |

同じタブで `Add Event` を押し、イベント名に `input` を選びます。`prevent default` と `stop propagation` はオフのまま、`TypeScript Action` に次のコードを入力し、「更新（Update）」を押します。

```ts
$state.query = $event.target.value
```

![StudioのUpdate Tag画面。Attributeタブでinputイベントを設定し、入力欄の値をStateのqueryへ代入するActionを入力している](/images/searchable-list-input-action.png)

`input` イベントは入力欄の値が変わるたびに実行されます。`$event.target.value` に入力欄の現在の文字列が入ります。

## 3. 絞り込んだ一覧をLoopで表示する

`Main / Retention` を右クリックし、`Add declare → Variable` を選びます。Idを `matches` にし、`Mutable` と `Specify Value Type` はオフのまま、`Initial` に次の式を入力して作成します。

```ts
['りんご', '青りんご', 'みかん', 'バナナ']
  .filter((fruit) => fruit.includes($state.query.trim()))
```

`matches` は、その時点の `query` を含む果物の配列です。検索語の前後の空白は `trim()` で取り除きます。検索語が空なら全件が残ります。

1. `div` の下に `ul` のTagを追加します。`ul` を右クリックし、`Add directive → Loop` を選びます。
2. `Mode` を `For Each`、`Collection` を `$var.matches` にします。`Item Variable` に `fruit`、`Index Variable` に `index` を入力して作成します。
3. `Loop` を右クリックして `Add view → Tag` を選び、`li` を作ります。その子にTextを追加し、式モードに切り替えて `$var.fruit` を入力します。

![StudioのUpdate Loop画面。ModeはFor Each、Collectionは$var.matches、Item Variableはfruit、Index Variableはindex](/images/searchable-list-loop.png)

Loopは `matches` の各項目について `li` を1つ表示します。`$var.fruit` はその行の果物名です。

## 4. 0件のときだけConditionalで案内を出す

1. `div` を右クリックし、`Add directive → Conditional` を選びます。`Conditional` は `ul` と同じ階層に置きます。
2. 自動で作られた `If` を右クリックし、`Modify` の `Condition` に次の式を入力して更新します。

   ```ts
   $var.matches.length === 0
   ```

   ![StudioのUpdate If画面。Conditionに$var.matches.length === 0を設定している](/images/searchable-list-if.png)

3. `If` を右クリックして `Add view → Tag` を選び、`p` を作ります。`p` の子に固定値 `該当する果物がありません。` のTextを追加します。

LoopとConditionalが同じ `matches` を参照するので、一覧が0件のときだけ案内が表示されます。完成した表示ツリーは次の構造になります。

```text
Main / Elements
└─ Tag: div（Style: search-page）
   ├─ Tag: h1 / Text: 果物一覧
   ├─ Tag: input（inputイベントでqueryを更新）
   ├─ Tag: ul
   │  └─ Loop（For Each: $var.matches）
   │     └─ Tag: li / Text（式）: $var.fruit
   └─ Conditional
      └─ If（$var.matches.length === 0）
         └─ Tag: p / Text: 該当する果物がありません。
```

## 5. Previewで検索を試す

`fruit-search` を選択し、`T → run → Enter` でPreviewを開きます。検索欄が空の状態では、果物が4件表示されます。

検索欄に `りんご` と入力すると、「りんご」と「青りんご」の2件が表示されます。

![StudioのPreview。検索欄に「りんご」が入り、一覧に「りんご」と「青りんご」の2件が表示されている](/images/searchable-list-results.png)

検索語を `ぶどう` に変えると、一覧が空になり、「該当する果物がありません。」と表示されます。検索欄を空にすると、再び4件すべてが表示されます。

![StudioのPreview。検索欄に「ぶどう」が入り、「該当する果物がありません。」と表示されている](/images/searchable-list-empty.png)
