---
title: アプリを配布する
description: Bundleを作成し、Client用のパッケージやWindows実行ファイルとして配布します。
---

Mebacoでは、アプリケーションをBundle単位で配布します。配布するBundleをBuildしてRevisionを作成し、Client用の `.mbcapp` またはWindows x64用の `.exe` として書き出します。

## App・Launcher・Bundleの関係

[App](/reference/elements/app/) は、画面や処理を持つ実行単位です。最初に表示する画面や、起動時に受け取る値を定義します。
[Launcher](/reference/elements/launcher/) は、起動するAppと、そこへ渡す起動引数の値を組み合わせた設定です。同じAppに複数のLauncherを用意すると、起動時の設定を切り替えられます。
[Bundle](/reference/elements/bundle/) は、配布するLauncherを選ぶ設定です。選んだLauncherの対象Appと、その依存関係から、CommonやResourceなどを含む配布範囲が決まります。

```text
Bundle（配布対象を選ぶ）
 ├─ Launcher A（Appと起動引数）─→ App A
 └─ Launcher B（Appと起動引数）─→ App B
```

例えば在庫一覧のAppをテスト用と本番用で起動する場合、同じAppを参照するLauncherを2つ作れます。両方を配布するなら、BundleのTargetsでその2つを選びます。Project内での各設定の位置は[Projectの構造](/reference/elements/project/)を参照してください。

## 1. Launcherを準備する

Projectに配布したいAppとLauncherを用意します。Launcherの対象Appと起動引数を確認し、配布に必要な遷移先やResourceがImportに登録されているかを確認します。[Launcherの設定項目](/reference/elements/launcher/#設定項目) · [Bundleに含まれる範囲](/reference/elements/bundle/#参照とスコープ)

## 2. Bundleを作成する

Projectの **Release > Bundles** を右クリックして **Add bundle** を選び、重複しない1〜32文字のIdを付けます。**Targets** タブの **Launchers** で **Add** を押し、配布するLauncherを少なくとも1つ選択します。右側の **Dependency preview** で、含まれるAppとResourceを確認できます。

![StudioのCreate Bundle画面。Idにdesktopを設定し、2つのLauncherを選んだ状態](/images/distribution-bundle.png)

## 3. BuildしてRevisionを作る

Workspaceで `T` を押してTerminalを開き、作ったBundleのIdを指定してBuildします。この例では `desktop` を指定し、`Enter` で実行します。

```text
build desktop
```

初回のBuildに成功すると、Terminalに `Bundle 'desktop' was built as Revision 1.` と表示されます。エラーが出た場合は、指摘された要素や参照を修正してBuildし直します。

![StudioのTerminal。build desktopの実行後に、Bundle 'desktop' was built as Revision 1. と表示されている](/images/distribution-build-success.png)

### BundleのRevisionを確認する

`Esc` でTerminalを閉じ、開発ツリーの `Release / Bundles / desktop` を右クリックして `Modify` を選びます。`Update Bundle` の `Revision` タブを開き、Terminalで報告された番号と `Generation` が一致していることを確認します。この例では `1` です。

![StudioのUpdate BundleのRevisionタブ。Generationが1で、Content hashとBuilt atが記録されている](/images/distribution-bundle-revision.png)

確認後は「キャンセル」で画面を閉じます。[Revisionの項目と更新条件](/reference/project-files/#bundleとrevision)

## 4. 保存して出力形式を選ぶ

Revisionを確認したら `Ctrl+S` でProjectを保存します。初回は `.mbc` の保存先を選びます。Build後に配布内容を変更した場合は、もう一度BuildしてRevisionを確認し、Projectを保存してから出力します。

### Client用のパッケージを出力する

再び `T` でTerminalを開き、Buildしたときと同じBundle Idを指定します。

```text
release desktop
```

保存ダイアログで `desktop.mbcapp` の保存先を選びます。Terminalに `Release package saved as desktop.mbcapp.` と出たら、確認したRevisionのパッケージが出力されています。配布先では[Clientにインストールして起動](#clientにインストールして起動する)します。

### Windows実行ファイルを出力する

Bundle Runnerを含むWindows版StudioのCommand Consoleで実行し、保存ダイアログで `.exe` の出力先を選びます。

```text
release desktop --exe
```

ソースからStudioを起動していてBundle Runnerが見つからない場合は、`code/apps/studio` で `npm run build:bundle-runner` を実行してStudioを再ビルドします。

出力した `.exe` を開きます。Launch SetupでLauncherを選び、Resourceがある場合は配布先PC上のファイルやフォルダを割り当てます。準備ができたら **Launch** を押します。

対応環境、アイコン指定、Launch Setupを省略するための条件は[Windows実行ファイルの出力条件](/reference/project-files/#windows実行ファイルの出力条件)を参照してください。

## Clientにインストールして起動する

ClientのPackage画面でInstallから`.mbcapp`を選びます。インストール済みPackageを選択してLaunch Setupを開き、Launcherを選びます。Resourceが含まれる場合はResourceごとに利用者PC上のパスを割り当てます。ReadyになったらLaunchします。

![配布先のLaunch Setup画面。左側で「在庫一覧」が選ばれ、右側にReadyとLaunchボタンが表示されている](/images/distribution-launch-setup.png)

起動できない場合は、配布先のパス、アクセス権、ファイルの存在を確認します。[配布後のResourceとStorage](/reference/project-files/#clientのインストールと更新)

Launchすると、同じMebacoウィンドウ内の専用実行画面に切り替わります。固定ヘッダーの「アプリを終了」からLaunch Setupへ戻ると、選択したLauncherが保持されています。

## 更新時

Projectを変更したら、Buildで新しいRevisionを作り、保存後に同じBundleをReleaseします。Clientでは対象Packageを選んでUpdateから新しい `.mbcapp` を指定し、表示されたRevisionを確認します。[更新とダウングレードの判定](/reference/project-files/#clientのインストールと更新)

## 関連リファレンス

- [Bundle](/reference/elements/bundle/)
- [Command Console](/reference/command-console/)、[保存形式とBundle](/reference/project-files/)
- [Appと共通定義を移す](/guides/transfer/)
