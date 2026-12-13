---
title: Transition
description: 実行時にImport済みの別Appへ引数付きで遷移する処理。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Transitionは、処理の流れの中で、今のAppから別のAppを開くために使います。例えばHomeからSettingsを開き、起動引数で最初に表示する設定の項目を指定できます。

## 配置場所と操作

まず、遷移元のAppで `Import / Transitions` を右クリックして `Modify` を選び、遷移先のAppを登録します。次にFunctionの `Procedure` またはRetentionを右クリックし、`Add statement → Transition` を選びます。作成画面の `App` に遷移先を選び、起動引数があれば `Arguments` で値を指定します。

## 子要素

子Elementはありません。App参照と引数Bindingを保持します。

## 設定項目

| 項目 | 内容 |
| --- | --- |
| App | 遷移先。所属AppのTransitionsでImport済みのAppから選択 |
| Arguments | 遷移先のLaunch Argumentsに渡すBinding |

## 参照とスコープ

遷移先候補と引数契約は、Transitionの所有元AppおよびそのTransitions Importから取得されます。Binding式は呼び出し元のFormula Contextで評価されます。

## 実行時の動作

実行時に遷移先がImport済みかを確認し、Bindingを解決後にTransition要求を出します。未設定・未Import・Bindingエラーの場合は遷移せずRuntime Errorを返します。

## 最小例

Settingsに文字列の起動引数 `section` を作り、Mainに式 `'表示セクション: ' + $launch.section` のTextを置きます。Homeの `Import / Transitions` にSettingsを登録したら、HomeにFunction `openSettings` を作り、ImplementationのModeを `Procedure` にします。そのProcedureにTransitionを追加し、`App` に `settings`、`Arguments` の `section` に固定値 `search` を指定します。

![StudioのCreate Transition画面。Appにsettingsを選び、起動引数sectionに固定値searchを指定している](/images/values-actions-transition.png)

Homeの「設定を開く」ボタンの `click` Actionから `$fn.openSettings();` を実行すると、Settingsが開き、「表示セクション: search」と表示されます。

イベントActionから直接開く場合は、同じ引数を `$transition.settings({ section: 'search' });` で指定できます。[ボタンから別Appを開く手順](/guides/app-transitions/)

## 制約と注意点

- 対象AppをImportするだけでは遷移処理は実行されません。
- Appに必須Launch Argumentがある場合、適切なBindingを指定します。
- Bundle Buildでは遷移先Appとその依存が検証・収録対象になります。

## 関連項目

- [Transitions](/reference/elements/transitions/)、[Import](/reference/elements/imports/)
- [Action](/reference/elements/action/)、[Launch Argument](/reference/elements/launch-argument/)、[Bundle](/reference/elements/bundle/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="transition" />
