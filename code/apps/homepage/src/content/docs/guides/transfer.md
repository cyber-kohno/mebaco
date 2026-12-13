---
title: Appと共通定義を移す
description: StudioでAppやCommon / Declaresを書き出し、別のProjectに取り込みます。
---

別のProjectで編集・再利用するために、Appや `Common > Declares` を `.mbcexp` に書き出せます。ファイルに応じて対応するインポートコマンドを使います。

各コマンドはStudioでProjectを開き、ツリーを操作している状態で `T` キーを押してCommand Consoleから実行します。

## Appと依存関係を移す

1. 移行元のProjectを開き、`export app main` を実行します。`main` は書き出したいAppのIdに置き換えます。
2. 保存ダイアログで、たとえば `main.mbcexp` として保存します。
3. 移行先のProjectを開き、`import app` を実行して、保存した `.mbcexp` を選びます。
4. ツリーの `Apps` で取り込まれたAppを確認し、移行先のProjectを保存します。Resourceを使う場合は、Preview前に移行先のDebug Configurationでパスを割り当てます。

![Appの取り込み後。Appsツリーにmainが追加され、Mainから共通ComponentのSummaryCardを参照している](/images/transfer-app-tree.png)

## Common / Declaresを移す

1. 移行元のProjectで `export common-declare` を実行し、`.mbcexp` を保存します。
2. 移行先のProjectで `import common-declare` を実行し、共通定義の `.mbcexp` を選びます。元のProjectファイルが手元にあれば、`.mbc` を直接選んで、その中の `Common > Declares` を取り込めます。
3. ツリーの `Common > Declares` で追加された定義を確認し、移行先のProjectを保存します。

![共通定義の取り込み後。CommonのDeclaresに定数pageTitle、Styleのcard、ComponentのSummaryCardが表示されている](/images/transfer-common-declares.png)

取り込みが止まった場合は、Command Consoleに表示されたIdや参照先を確認し、修正してからやり直します。[取り込みの条件と依存関係の扱い](/reference/project-files/#project間のインポートとエクスポート)

## 関連リファレンス

- [Command Console](/reference/command-console/)
- [保存形式とBundle](/reference/project-files/)

## 関連ガイド

- [アプリを配布する](/guides/distribute/)
- [Componentを再利用する](/guides/reuse-components/)
