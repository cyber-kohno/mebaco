---
title: Projectの構造
description: ProjectからApp、Entry、Componentへ続く構造を説明します。
---

Projectには、複数のAppと、各Appで使える共通定義をまとめられます。Appの `Entry` には、そのAppを起動したとき最初に表示するComponentを指定します。

## Counterの開発ツリーを読む

[最初のProject](/start/first-project/)で作った `counter` Appを例にします。開発ツリーでは、`Apps / counter / Declares / Components` に画面を定義した `Main` があり、`counter` の直下にある `Entry` に `component: [Main]` と表示されます。

```text
Project
├─ Apps
│  └─ App: counter
│     ├─ Import                     Appで利用する機能の設定
│     ├─ Store                      AppのStateとEffect
│     ├─ Declares / Components
│     │  └─ Component: Main         Counterの画面と振る舞いの定義
│     └─ Entry → Main               起動時に参照するComponent
└─ Common                          複数のAppで使える定義
```

![Studioの開発ツリー。counterのDeclares / ComponentsにComponent Mainがあり、App直下のEntryにcomponent: [Main]と表示されている](/images/project-structure-counter-tree.png)

## Entryの参照先を確認する

`counter` の `Entry` を右クリックし、`Modify` を選びます。`Update Entry` の `Component` 欄で `Main` が選ばれていることを確認します。Appを追加するときにMainの自動生成を選ぶと、この参照も一緒に設定されます。Mainを手動で作った場合は、この欄で `Main` を選び、「更新（Update）」を押します。

![StudioのUpdate Entry画面。ComponentにMainが選択され、Value Propsがないと表示されている](/images/project-structure-entry-main.png)

`Component` の候補には、同じApp内の通常のComponentが表示されます。参照先にValue Propがあれば、`Props` 欄で起動時に渡す値を設定できます。Counterの `Main` はValue Propを持たないため、Propsの設定は不要です。

## counterを起動するとMainが表示される

1. 開発ツリーで `counter` Appを選び、`T → run → Enter` でPreviewを起動します。
2. Studioは `counter` のEntryを読み取り、参照先の `Main` を最初の画面として表示します。
3. `Main` のState `count` は初期値 `0` で始まります。`Main / Elements` にある数値と `+1` ボタンがPreviewに表示され、ボタンを押すと数値が `1` に変わります。

Projectを保存すると、`Main` の定義と、Entryが `Main` を参照する設定がProjectファイルに書き出されます。

設定と制約は[App](/reference/elements/app/)、[Entry](/reference/elements/entry/)、[Component](/reference/elements/component/)の個別仕様を参照してください。ファイル形式の入口は[保存形式とBundle](/reference/project-files/)、その他の要素は[要素一覧](/reference/elements/)です。
