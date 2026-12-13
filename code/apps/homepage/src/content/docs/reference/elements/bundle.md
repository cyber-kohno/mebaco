---
title: Bundle
description: 配布するLauncherの選択、App・Resourceの依存関係、BuildとReleaseの条件を説明します。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

Bundleは、Projectから配布するLauncherを選んでまとめる設定です。例えば在庫一覧と集計レポートを一緒に届けるときは、両方のLauncherを一つのBundleに登録します。選んだLauncherとその依存関係から、Client用パッケージやWindows実行ファイルに含まれる範囲が決まります。

## Release

Project直下の `Release` は配布設定の入口です。配下の `Bundles` とともにProject作成時に用意されます。

![開発ツリーのReleaseを展開した画面。Releaseの下にBundlesがあり、その下に在庫ツール用のdesktop Bundleがある。](/images/reference-bundle-tree.png)

### Bundles

`Bundles` は個別のBundleをまとめる一覧です。右クリックして `Add bundle` を選びます。配布先や用途によってLauncherの組み合わせを変えたい場合は、同じProjectに別のBundleを作れます。作成したBundleは一覧内で並べ替えでき、個別に編集・削除できます。

## Targetsの設定

作成したBundleを右クリックして `Modify` を開きます。`Targets` タブでは、コマンドで指定するId、配布先で使う表示名、対象のLauncherを設定します。選んだLauncherから導出されたAppとResourceは、右側の `Dependency preview` に表示されます。

![Bundle作成画面のTargetsタブ。IdとDisplay nameの下で在庫一覧と集計レポートを選び、右のDependency previewで対象Appを確認している。](/images/distribution-bundle.png)

| 項目 | 内容 |
| --- | --- |
| Id | コマンドでBundleを指定する識別子。1〜32文字で、同じBundles内で一意 |
| Display name | 配布したBundleの表示名。任意で最大64文字 |
| Launchers | 配布するLauncher。同じProjectから少なくとも1つ選ぶ |
| Dependency preview | 選んだLauncherから配布に含まれるAppとResourceを確認する表示欄 |

## 参照とスコープ

配布範囲は、選んだLauncherの起動先Appと、そのAppが宣言している依存関係で決まります。例えば、在庫一覧から別Appの詳細画面へ遷移できるようにするには、在庫一覧のAppのTransitionsに詳細画面のAppを登録します。登録したAppは遷移先の候補として配布に含まれます。

| 参照元 | 依存関係の扱い |
| --- | --- |
| Launcher | 起動先のAppを含める |
| AppのTransitions | 登録されたAppと、そのAppからの遷移先も再帰的に含める |
| AppのResource Imports | 参照するResourceの定義を含める。実ファイルやフォルダーは配布先で割り当てる |
| AppのStorage Imports | 参照するStorageの定義が存在するかを検証する。保存値は実行環境で管理する |
| AppのAsset Imports | 対象Assetとファイル内容を含める |
| AppとCommon | 配布対象のAppとCommonの宣言や式を検証する |

## BuildとRelease

Buildは参照・Binding・式を検証し、結果をRevisionとして記録します。Launcherが未選択の場合や、参照先の欠落、Bindingや式のエラーがある場合は、指摘された設定を修正して再Buildします。

`Revision` タブのGeneration、Content hash、Built atは、Build結果の確認に使います。Releaseは保存済みのProjectを再検証し、現在の配布内容が記録済みのRevisionと一致していれば、`.mbcapp` またはWindows x64用の `.exe` を出力します。

[Buildと出力の操作](/guides/distribute/) · [Revisionの見方とパッケージの更新条件](/reference/project-files/#bundleとrevision) · [コマンドの書式](/reference/command-console/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="release" />
<ElementReferenceEvidence kind="bundles" />
<ElementReferenceEvidence kind="bundle" />
