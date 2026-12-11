---
title: Appと共通定義を移す
description: StudioでAppやCommon / Declaresを書き出し、別のProjectに取り込みます。
---

別のProjectで編集・再利用するために、Appや `Common > Declares` を `.mbcexp` に書き出せます。ファイルに応じて対応するインポートコマンドを使います。

| 移したい内容 | 書き出し | 取り込み |
| --- | --- | --- |
| Appと必要な依存関係 | `export app <app-id>` | `import app` でAppの `.mbcexp` を選択 |
| `Common > Declares` の共通定義一式 | `export common-declare` | `import common-declare` で共通定義の `.mbcexp` または移行元の `.mbc` を選択 |

各コマンドはStudioでProjectを開き、ツリーを操作している状態で `T` キーを押してCommand Consoleから実行します。

## Appと依存関係を移す

1. 移行元のProjectを開き、`export app main` を実行します。`main` は書き出したいAppのIdに置き換えます。
2. 保存ダイアログで、たとえば `main.mbcexp` として保存します。
3. 移行先のProjectを開き、`import app` を実行して、保存した `.mbcexp` を選びます。
4. ツリーの `Apps` で取り込まれたAppを確認し、移行先のProjectを保存します。Resourceを使う場合は、Preview前に移行先のDebug Configurationでパスを割り当てます。

![Appの取り込み後。Appsツリーにmainが追加され、Mainから共通ComponentのSummaryCardを参照している](/images/transfer-app-tree.png)

書き出しには、選んだAppから参照をたどって特定できる遷移先App、共有Component・Styleなどの共通定義、Resource・Storageの定義、Assetの定義とファイル内容が含まれます。Resourceの参照先ファイルやフォルダと、Storageの保存済みデータは移行先で別途扱います。

取り込み時、同じIdで内容も一致する共通定義は再利用されます。AppなどのIdが衝突する場合、同じIdの共通定義で内容が異なる場合、参照先を解決できない場合は、Command Consoleに表示される項目を確認して修正します。

## Common / Declaresを移す

1. 移行元のProjectで `export common-declare` を実行し、`.mbcexp` を保存します。対象は `Common > Declares` にあるConstants、Styles、Types、Functions、Componentsです。
2. 移行先のProjectで `import common-declare` を実行し、共通定義の `.mbcexp` を選びます。元のProjectファイルが手元にあれば、`.mbc` を直接選んで、その中の `Common > Declares` を取り込めます。
3. ツリーの `Common > Declares` で追加された定義を確認し、移行先のProjectを保存します。

![共通定義の取り込み後。CommonのDeclaresに定数pageTitle、Styleのcard、ComponentのSummaryCardが表示されている](/images/transfer-common-declares.png)

共通定義の参照は `Common > Declares` 内で解決できる必要があります。定義のIdが移行先と衝突した場合は取り込み全体が止まります。Command Consoleに表示された定義を確認し、Idや参照を修正してからやり直します。

どちらのインポートも成功すると1回の編集として反映され、Undoでまとめて取り消せます。

## 関連ガイド

- [アプリを配布する](/guides/distribute/)
- [Componentを再利用する](/guides/reuse-components/)
