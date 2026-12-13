---
title: Command Console
description: 開発画面で使うコマンドの書式、対象範囲、実行条件。
---

Projectの開発ツリーを操作している状態で `T` を押すと、Command Consoleが開きます。選択中の要素によって候補が変わります。上下キーで候補を選び、Tabで補完し、Enterで候補の確定やコマンドの実行を行います。Escで閉じます。

## コマンド一覧

| 書式 | 用途と対象 |
| --- | --- |
| `help` | コマンドの説明を表示する |
| `clear` | Consoleの出力を消去する |
| `save [--as]` | 現在のProjectを保存する。`--as` は別名保存 |
| `verify [current\|project]` | 式を検証する。`current` は選択要素とその子孫、`project` はProject全体。省略時は所属Appを検証し、Appが選択範囲にないときは全体の検証を確認する |
| `run [<launcher-id>]` | 選択したApp、または選択要素の所属Appをプレビューする。Launcherを指定する場合は、そのAppを対象とするLauncherのIdを使う |
| `build <bundle-id>` | Bundleの依存関係と式を検証し、Revisionを記録する |
| `release <bundle-id> [--exe [--icon <asset-id>] [--direct-launch]]` | 保存済みのBuild結果を `.mbcapp` に出力する。`--exe` を指定するとWindows実行ファイルに出力する |
| `export app <app-id>` / `import app` | Appと依存関係を `.mbcexp` で別のProjectへ移す |
| `export common-declare` / `import common-declare` | Common / Declaresを移す。取り込み元には `.mbcexp` または `.mbc` を指定できる |
| `history [restore <history-number>]` | 現在のセッションの編集履歴を表示する。復元先を指定すると確認を表示する |
| `mcp <start\|stop\|status>` | 現在のProjectの開発セッションをMCPで公開・停止するか、状態を表示する |

`run` でLauncherを省略すると、対象Appの起動引数の定義に応じてLauncherの選択や値の入力へ進みます。Objectや配列の起動引数がある場合は、登録済みのLauncherが必要です。[Launcher](/reference/elements/launcher/)・[起動引数](/reference/elements/launch-argument/)

`release` にはBuild済みのRevisionが必要です。Projectに未保存の変更がある場合や、現在の配布内容とRevisionのContent hashが異なる場合は出力できません。EXEのオプションと互換性は[保存形式とBundle](/reference/project-files/#windows実行ファイルの出力条件)を参照してください。

## 操作ガイド

- [デバッグする](/guides/debug/)
- [アプリを配布する](/guides/distribute/)
- [Appと共通定義を移す](/guides/transfer/)
- [MCP・AI連携](/mcp/)
