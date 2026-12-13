---
title: リファレンス
description: Mebacoの要素、式、型、API、コマンド、保存と配布の仕様を調べます。
---

リファレンスでは、設定項目、引数と戻り値、既定値、利用条件、実行時の動作や互換性を確認できます。作業を順に進める手順は[使い方ガイド](/guides/)、機能の考え方やつながりは[基本概念](/concepts/)を参照してください。

## 分野

- [キーボードショートカット](/reference/keyboard-shortcuts/) — 開発ツリーの編集・移動とWorkspaceの操作
- [ツリー要素の無効化](/reference/disable-elements/) — 定義を残したままPreviewの表示・処理から一時的に外す
- [要素一覧と仕様台帳](/reference/elements/) — StudioのElement Registryとの網羅性を追跡
- [式・コード](/reference/expressions/) — 式の構文、参照名、検証、Action/Function
- [スクリプトAPI](/reference/script-apis/) — ファイル操作、SQLite、永続データ、HTTPサーバなど
- [Command Console](/reference/command-console/) — コマンドの書式と実行条件
- [型システム](/reference/types/) — 基本型、Object、Union、Signature
- [保存形式とBundle](/reference/project-files/) — Project間の移行、配布形式、Clientの更新、互換性
- [ローカルHTTPサーバ](/reference/http-server/) — ルート、静的ファイルの配信、Bearer認証
- [Project構造](/reference/elements/project/) — Apps、Launchers、Commonと起動引数
- [Style](/reference/elements/style/) — 見た目の再利用、Tagへの適用、引数、継承
- [Debug](/reference/elements/debug/)、[Bundle](/reference/elements/bundle/) — 開発設定と配布

## 仕様をつなげて読む

- 型を定義する: [Object Type](/reference/elements/object-type/)、[Union Type](/reference/elements/union-type/)、[Signature Type](/reference/elements/signature-type/)。全体像は[型システム](/reference/types/)。
- 式を書く: [式とスコープの概念](/concepts/expressions-and-scope/)、[式・コード](/reference/expressions/)。
- 値の保存・受渡し: [State](/reference/elements/state/)、[Props](/reference/elements/props/)、[Retention](/reference/elements/retention/)。
- 値と処理の定義: [Store](/reference/elements/store/)、[State](/reference/elements/state/)、[Variable](/reference/elements/variable/)、[Constant](/reference/elements/constant/)、[Function](/reference/elements/function/)、[Effects](/reference/elements/effects/)、[Effect](/reference/elements/effect/)、[Transition](/reference/elements/transition/)。
- 制御・非同期処理: [Conditional](/reference/elements/conditional/)、[Switch](/reference/elements/switch/)、[Loop](/reference/elements/loop/)、[Promise](/reference/elements/promise/)、[ProcedureとReturn](/reference/elements/function-procedure/)、[Block](/reference/elements/block/)。
- 外部ファイルと永続値: [Resource（ファイル・フォルダー・SQLite）](/reference/elements/resources/)、[Storage（Key Value）](/reference/elements/storage/)。
- アプリに同梱する素材: [Asset（ファイル・フォルダー）](/reference/elements/assets/)。
- 見た目と開発・配布: [Style](/reference/elements/style/)、[Debug](/reference/elements/debug/)、[Bundle](/reference/elements/bundle/)。
- [Project](/reference/elements/project/)、[Common](/reference/elements/common/)、[App](/reference/elements/app/)、[起動引数](/reference/elements/launch-argument/)、[Launcher](/reference/elements/launcher/)
- Component定義と表示ツリー: [Component](/reference/elements/component/)、[Elements](/reference/elements/elements/)。
- Appの利用項目: [Import（Resource・Storage・Asset）](/reference/elements/imports/)。
- App間の遷移: [遷移先を登録するTransitions](/reference/elements/transitions/)、[遷移を実行するTransition](/reference/elements/transition/)。

## 個別要素のページ書式

各要素の仕様ページでは、概要、配置場所、許可される子要素、設定項目、参照とスコープ、Runtimeでの動作、最小例、制約、関連要素、導入バージョン、根拠ソースをそろえます。

## Counterで使う基本要素

| 要素 | 調べられる内容 |
| --- | --- |
| [App](/reference/elements/app/) | 実行単位、Id、起動時の構造 |
| [Entry](/reference/elements/entry/) | Appを起動したときに最初に表示する画面の指定 |
| [Component](/reference/elements/component/) | 画面部品の定義、子構造、表示インスタンス |
| [State](/reference/elements/state/) | 型、初期化順、更新と再描画、値の寿命 |
| [Tag](/reference/elements/tag/) | 対応タグ、属性、イベント、Ref・Partial |
| [Text](/reference/elements/text/) | 固定値と式、文字列型、診断表示 |

## Componentを再利用するとき

| 調べたいこと | 個別仕様 |
| --- | --- |
| 入力を定義・指定する | [Props](/reference/elements/props/) / [Value Prop](/reference/elements/value-prop/) |
| 定義を画面で使う | [Component Use](/reference/elements/component-use/) |
| 差し込みの契約と位置 | [Slots](/reference/elements/slots/) / [Slot](/reference/elements/slot/) / [Slot Use](/reference/elements/slot-use/) |
| 使用箇所に内容を作る | [Slot Contents](/reference/elements/slot-contents/) / [Slot Content](/reference/elements/slot-content/) |
| 表示に使う値を準備する | [Retention](/reference/elements/retention/) |

手順を試す場合は[Componentを再利用する](/guides/reuse-components/)へ進んでください。
