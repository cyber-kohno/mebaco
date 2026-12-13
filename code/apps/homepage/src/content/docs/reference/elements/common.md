---
title: Common
description: 複数のAppで使う定義、ファイル、保存先をまとめる場所。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Commonは、同じProjectの複数のAppで使う定義をまとめる場所です。例えば、HomeとSettingsに同じ見た目の見出しを置くなら、共通のStyleをここに定義し、両方のAppから使えます。使うAppが1つなら、そのAppのDeclaresに定義すると利用範囲が分かりやすくなります。

## 配置場所と操作

Project直下に初期配置されます。Common自身に追加・削除の操作はなく、その子要素を編集します。

## 子要素

共有したいものに応じて置き場所を選びます。

| 共有したいもの | 開く場所 |
| --- | --- |
| 定数、Style、型、関数、画面部品 | [Declares](/reference/elements/declares/) |
| Appから開く外部ファイルなどの利用設定 | [Resources](/guides/resources-storage/#resourceを使う) |
| Projectに取り込む画像などの素材 | [Assets](/reference/elements/assets/) |
| Appからデータを読み書きする保存先の設定 | [Storage](/guides/resources-storage/#storageを使う) |

![Studioの開発ツリー。Common直下のDeclares、Resources、Assets、Storageと、展開したDeclaresの定義コンテナが見えている](/images/reference-common-tree.png)

## 設定項目

Common自体の編集可能な値はありません。各子要素の定義でId、型、権限などを設定します。

## 参照とスコープ

Commonの宣言はProject内の複数Appから参照できます。App側でResourceやStorageを使うにはImportが別途必要です。Commonに定義しただけで全AppのAPIへ自動注入されるとは限りません。

## 実行時の動作

Commonは単体実行されません。App RuntimeやBundleが必要な定義を解決します。Bundle ModuleにはCommonの宣言が含まれますが、Resourcesコンテナ全体ではなく、Appから参照されるResourceがPackage対象として解析されます。

## 最小例

例えば、同じテキストファイルを使うAppが2つあるときは、CommonのResourcesで定義を1件作り、両方のAppでImportします。ファイルの指定から読み込みまでの操作は、[ResourceとStorage](/guides/resources-storage/#resourceを使う)にあります。

## 制約と注意点

- App固有の型・変数・定義とCommonスコープを混同しないでください。
- ResourceとStorageは定義と利用Importが別手順です。
- Commonの変更は、その定義を参照する複数AppやBundleに影響し得ます。

## 関連項目

- [Project](/reference/elements/project/)、[Resources](/reference/elements/resources/)、[Storage](/reference/elements/storage/)
- [型システム](/reference/types/)、[Bundle](/reference/elements/bundle/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="common" />
