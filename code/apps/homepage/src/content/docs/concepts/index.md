---
title: 基本概念
description: ToDoボードを例に、MebacoのUI、スコープ、Style、Component、AppとLauncherの関係を紹介します。
---

Mebacoは、コンポーネントを中心としたUI開発に、ツリー構造によるスコープ管理を組み合わせた開発環境です。画面の要素を配置した場所から、利用できる値や処理が決まります。Studioはその範囲に合わせて型補完を提供し、UIとロジックの構築を支えます。

ここでは「チーム ToDo ボード」を例に、開発ツリーと実行時の画面を見比べながら、Mebacoの構造を紹介します。

## UIをツリーで組み立てる

Componentの `Elements` にTag、Text、Conditional、Loopなどを置きます。Tagの親子関係が、画面の入れ子を表します。ToDoボードでは、入力欄や絞り込みボタン、タスク一覧を同じ画面に配置しています。

![StudioでTodoBoardのElementsを展開した開発ツリー。見出し、入力欄、ボタン、タスク一覧の構造が見える](/images/concept-todo-tree.png)

上の開発ツリーで組み立てた「チーム ToDo ボード」を、Studio内のPreviewで実行した画面です。背景のツリーを見ながら、入力欄やボタン、タスク一覧の動作を確認できます。

![Studioの開発ツリーを背景に、作成したチームToDoボードをPreviewで実行している画面](/images/todo-board-preview.png)

```text
Component: TodoBoard
└─ Elements
   └─ Tag: main
      ├─ Tag: h1 → Text: チーム ToDo ボード
      ├─ Tag: div → 入力欄・追加ボタン
      ├─ Tag: div → 絞り込みボタン
      └─ Tag: section
         └─ Loop → TaskRowをタスクごとに配置
```

[UIを組み立てる](/guides/build-ui/) · [Tag](/reference/elements/tag/)

## 値と処理を使う場所に置く

Stateは操作によって変わる値を持ちます。表示用の計算は `Retention` のVariableに置くと、その範囲のElementsから使えます。ToDoボードでは、AppのStateにタスクと絞り込み条件を持ち、TodoBoardのRetentionで表示対象の `visibleTasks` を計算します。

イベントではTypeScriptでStateを更新できます。共通の処理はFunctionとして定義できます。Studioは配置場所に応じた参照名を補完に表示します。

![AppのStateとComponentのRetentionのスコープ。App内で共有する値とTodoBoardの配下で使う変数を示す](/images/concept-scope.svg)

Component内のStateはそのComponentの範囲で使えます。RetentionのVariableは宣言順に後続から参照できます。別Componentに表示用の値を渡すときはPropsを使います。

[ComponentとRetention](/concepts/component/) · [式とスコープ](/concepts/expressions-and-scope/)

## Styleで見た目を共有する

Styleに背景色、余白、文字サイズなどのCSSプロパティを定義し、Tagに適用します。ToDoボードの `task-card` は各タスク行の背景や枠をまとめています。同じStyleを使うTagに変更を反映できます。プロパティの値には式も指定できます。

```text
Common / Styles / task-card
    └─ 適用 → TaskRow / Tag: div
                 └─ Loopで各タスク行に表示
```

[Styleを適用する](/guides/style-app/) · [Style](/reference/elements/style/)

## Componentで画面を再利用する

ComponentはElements、Retention、Stateなどをまとめる画面の単位です。ToDoボードの `TaskRow` はチェック欄、タイトル、削除ボタンを定義します。Loopの中でComponent Useとして配置し、各行のタスクを `task` Propsに渡します。

```text
TaskRow の定義 ──→ チェック欄・タイトル・削除ボタン
        ↑
TodoBoard / Loop
  ├─ TaskRow を使用 ← task: 仕様レビューの議事録を共有する
  └─ TaskRow を使用 ← task: リリース手順を確認する
```

Componentの定義を変えると、そのComponentを使う各行の表示にも反映されます。

[Componentを再利用する](/guides/reuse-components/) · [Component](/reference/elements/component/)

## Appを起動単位としてまとめる

Projectには複数のAppとCommonの共有定義を置けます。Appは起動できる単位で、Entryが最初に表示するComponentを指定します。ToDoボードの `team-todo` Appは、Entryから `TodoBoard` を表示します。

![Project内のApp、Launcher、Bundleの参照関係。AppのEntryがComponentを指定し、LauncherがAppを参照し、BundleがLauncherを選ぶ](/images/concept-project.svg)

[Projectの構造](/concepts/project-model/) · [App](/reference/elements/app/) · [Entry](/reference/elements/entry/)

## Launcherで起動設定を選ぶ

Launcherは、起動するAppと、そのAppへ渡す起動引数の値を組み合わせた設定です。同じAppでも、テスト用と本番用などのLauncherを用意できます。Bundleは配布するLauncherを選び、対象Appの依存関係から配布範囲を決めます。

[起動引数で環境を切り替える](/guides/launch-arguments/) · [Launcher](/reference/elements/launcher/) · [アプリを配布する](/guides/distribute/)

## 次に試す

[最初のProject](/start/first-project/)で画面とStateを作り、Previewで動作を確かめられます。各要素の設定や制約は[リファレンス](/reference/)を参照してください。
