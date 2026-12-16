---
title: Studioの画面操作
description: 開発ツリーの表示ルート、要素経路、検索、Reference Graphを使って編集対象をたどります。
---

## 開発ツリーの表示ルート

大きなProjectの一部分を編集するときは、対象ノードを表示上のルートにできます。そのノードと配下の要素に表示範囲が絞られ、周囲の枝を気にせず編集できます。Projectの構造はそのままです。

ツリーでComponentなどのノードを選択して `Q` を押します。左側の要素経路にあるノードを右クリックしても、そのノードを表示ルートにできます。

![Studioの開発ツリーでTodoBoard Componentを選択している。左側にProjectからTodoBoardまでの要素経路が表示されている](/images/studio-tree-full.png)

![TodoBoardを表示ルートにした開発ツリー。左側には上位の要素経路も残っている](/images/studio-tree-root.png)

表示範囲を一段上に戻すには `Ctrl` + `←`、選択ノードへ向かって一段絞るには `Ctrl` + `→` を使います。要素経路でProjectを右クリックすると全体表示に戻ります。

## 要素経路から移動する

左側の要素経路は、Projectから選択中のノードまでの親子関係を表示します。行をクリックするとそのノードへ移動し、右クリックすると表示ルートを切り替えます。経路を使えば、深い位置から親要素に戻れます。

## 要素を検索する

### Element Idで検索する

`Ctrl` + `P` を押すと要素検索が開きます。

#### 条件指定なし

入力欄を空にすると、Idを検索できる要素が一覧に表示されます。kindと要素経路を見ながら候補を探せます。

![条件を入力せず、要素の候補一覧を表示した検索画面](/images/studio-search-element-all.png)

#### IDフィルタ

Idの一部を入力すると、大文字・小文字を区別せず部分一致で探します。画像の `task` では、TaskRow、task、task-card が候補に出ています。空白に続けてkindを入力すると、`TaskRow component` のように種類も絞れます。

![Element Id検索でtaskを入力し、TaskRowなどの候補を表示している](/images/studio-search-element.png)

#### 完全一致

Idの先頭に `!` を付けると完全一致で探します。画像の `!task` はIdがtaskの要素を表示します。kindにも `!` を付けて完全一致を指定できます。

![Element Id検索で!taskを入力し、Idがtaskの要素だけを表示している](/images/studio-search-element-exact.png)

### Node Idで検索する

`Ctrl` + `N` を押し、ノード番号を入力します。例えば `55` または `node-55` で、番号が一致するノードを探せます。Node Idはツリー上のノードを識別する番号です。要素経路やReference Graphに表示された番号を入力すると、そのノードへ移動できます。

![Node Id検索でノード番号を入力し、一致するノードを表示している](/images/studio-search-node.png)

どちらの検索でも、候補を上下キーで選んで `Enter` を押すか、クリックすると対象ノードへ移動します。 `Escape` で検索を閉じます。

## 参照元と依存先をたどる

Reference Graphは通常表示されており、ツリーの選択ノードに応じて内容が切り替わります。`R` で表示と非表示を切り替えられます。**References** は選択ノードを参照している要素、**Dependencies** は選択ノードが参照している要素です。要素によって表示される項目は異なります。

![TodoBoard Componentを選択したReference Graph。ReferencesからEntryなどの参照元を確認できる](/images/studio-reference-graph.png)

![Styleを適用したTagを選択したReference Graph。Dependenciesに使用中のStyleが表示されている](/images/studio-reference-dependencies.png)

一覧の `node-番号` をクリックすると、その要素へ移動します。表示ルートの外にある要素へ移動するときも、Studioが移動先を表示できるように範囲を調整します。パネルの `×` でも非表示にできます。

## 画面例のProject

画面例には、タスクを追加・完了・削除して絞り込める「チーム ToDo ボード」を使用しています。

![チームToDoボードのPreview。未完了件数とタスク一覧、追加・絞り込み操作が表示されている](/images/todo-board-preview.png)

## 関連項目

- [キーボードショートカット](/reference/keyboard-shortcuts/)
- [Projectの構造](/concepts/project-model/)
