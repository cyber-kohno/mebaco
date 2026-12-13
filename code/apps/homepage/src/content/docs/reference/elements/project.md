---
title: Project
description: Mebacoのアプリ、共通定義、開発設定、配布設定をまとめるルート。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Projectは、作っているAppと、起動・動作確認・配布に使う設定をひとまとめにして編集・保存する単位です。例えば、同じツールのHomeとSettingsを1つのProjectに置き、両方で使う見た目はCommonで共有できます。

初めて作る場合は、[最初のProject](/start/first-project/)でAppを作成し、Previewで動かして保存するまでを試せます。

## 配置場所と操作

Workspaceのツリー最上位です。新規ProjectではStudioが標準の子要素を初期生成します。Project自体にElement編集メニューはありません。

## 子要素

開発ツリーのProject直下では、作業に応じて次の場所を開きます。

| やりたいこと | 開く場所 |
| --- | --- |
| Appを作る | [Apps](/reference/elements/app/#apps) |
| どのAppをどの値で起動するか登録する | [Launchers](/reference/elements/launcher/#launchers) |
| 配布用のBundleを作る | [Releaseから配布する](/guides/distribute/) |
| 複数Appで使う定義をまとめる | [Common](/reference/elements/common/) |
| 開発用のファイルパスを設定して動作を確かめる | [Debugで動作を確認する](/guides/debug/) |

![新規Projectを開いたStudioの開発ツリー。Project直下にApps、Launchers、Release、Common、Debugが並んでいる](/images/reference-project-tree.png)

## 設定項目

Projectモデルには内部の`projectId`があります。通常のユーザー設定欄ではありません。ファイル名や保存場所はProjectの保存操作で扱います。

## 参照とスコープ

Commonの宣言は共有スコープ、App内の宣言はそのAppに属するスコープです。LauncherやBundleはProject内のAppを参照します。Appから別Appへの画面遷移はTransition Importに基づきます。

## 実行時の動作

Projectルート自体は画面として実行されません。PreviewやClient RuntimeはProjectから対象AppのRuntime構成を組み立てます。保存形式、復元、互換性は[Projectファイル仕様](/reference/project-files/)を参照してください。

## 最小例

Counterを作る場合は、まずAppsに `counter` を追加して、最初の画面になるMainを編集します。ツリーでAppとMainのつながりを確認するには、[Projectの構造](/concepts/project-model/)を参照してください。

## 制約と注意点

- 一部のProject領域は初期生成・管理されるため、任意Elementのように移動・削除するものではありません。
- Project保存とBundle Releaseは別操作です。Projectファイルを渡してもClient用`.mbcapp`にはなりません。
- Project内のResource定義だけでは実行時の外部パスは決まりません。DebugまたはClient側のBindingが必要です。

## 関連項目

- [基本概念](/concepts/project-model/)、[App](/reference/elements/app/)、[Common](/reference/elements/common/)
- [Projectファイル仕様](/reference/project-files/)、[最初のProject](/start/first-project/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="project" />
