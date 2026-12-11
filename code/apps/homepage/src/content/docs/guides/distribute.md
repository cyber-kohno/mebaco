---
title: アプリを配布する
description: Bundleを作成し、Client用のパッケージやWindows実行ファイルとして配布します。
---

Bundleには配布対象のLauncherと、その起動に必要なApp・Common・Resourceなどをまとめます。Buildで検証してRevisionを作成し、Client用の `.mbcapp` またはWindows x64用の `.exe` として書き出せます。

## 1. Launcherを準備する

Projectに配布したいAppとLauncherを用意します。Launcherの対象App、Launch ArgumentsとBindingを確認します。Bundleは対象AppのTransitions Importに列挙されたAppを再帰的に含めます。Transition Elementや`$transition`を実際に使うかどうかだけでは選別しないため、Import一覧も見直してください。Resourceは各AppのResource Importsを基に含まれます。

## 2. Bundleを作成する

Projectの **Release > Bundles** を右クリックして **Add bundle** を選び、重複しない1〜32文字のIdを付けます。**Targets** タブの **Launchers** で **Add** を押し、配布するLauncherを少なくとも1つ選択します。右側の **Dependency preview** で、含まれるAppとResourceを確認できます。

![StudioのCreate Bundle画面。Idにdesktopを設定し、2つのLauncherを選んだ状態](/images/distribution-bundle.png)

Bundleの範囲は選択Launcherから到達するAppとTransition先、Appが参照するResourceです。共通Moduleも含まれますが、Common配下のResourcesフォルダーは別途必要なResourceだけが対象になります。無関係なAppは含まれません。

## 3. BuildしてRevisionを作る

WorkspaceのTerminalでBundle Idを指定してBuildします。

```text
build desktop
```

BuildはLauncher・App・Transition・Component参照、Resource/Storage Importと式検証などを確認します。エラーがあれば表示されたElementや参照を直して再実行してください。成功するとGeneration、Content hash、Built atがRevision欄に記録されます。同じ内容ならGenerationは増えません。

## 4. 保存して出力形式を選ぶ

Build後にProjectを保存します。Build後にBundleの内容が変わった場合は、Buildし直してもう一度保存してください。

### Client用のパッケージを出力する

```text
release desktop
```

保存先を選ぶと `.mbcapp` が出力されます。配布先では[Clientにインストールして起動](#clientにインストールして起動する)します。

### Windows実行ファイルを出力する

Bundle Runnerを含むWindows版StudioのCommand Consoleで実行し、保存ダイアログで `.exe` の出力先を選びます。

```text
release desktop --exe
```

ソースからStudioを起動していてBundle Runnerが見つからない場合は、`code/apps/studio` で `npm run build:bundle-runner` を実行してStudioを再ビルドします。

WebView2が入ったWindows x64で、出力した `.exe` を開きます。Launch SetupでLauncherを選び、Resourceがある場合は配布先PC上のファイルやフォルダを割り当てます。準備ができたら **Launch** を押します。

| オプション | 用途と条件 |
| --- | --- |
| `--icon <asset-id>` | EXEとウィンドウのアイコンを設定します。`Common > Assets` の [File Asset](/reference/elements/asset/) のIdを指定します。空でない8 MiB以下のファイルで、正方形の静止PNG（1辺256〜2048 px）または正方形の画像を1枚以上含むICO（1辺256 px以下）を使えます。 |
| `--direct-launch` | EXEを開くとすぐにアプリが起動します。BundleのLauncherが1つで、遷移先のAppも含めてResource依存がない場合に使えます。 |

両方のオプションを組み合わせる場合は、たとえば `release desktop --exe --icon app-icon --direct-launch` と入力します。

## Clientにインストールして起動する

ClientのPackage画面でInstallから`.mbcapp`を選びます。インストール済みPackageを選択してLaunch Setupを開き、Launcherを選びます。Resourceが含まれる場合はResourceごとに利用者PC上のパスを割り当てます。ReadyになったらLaunchします。

![配布先のLaunch Setup画面。左側で「在庫一覧」が選ばれ、右側にReadyとLaunchボタンが表示されている](/images/distribution-launch-setup.png)

Client側のResource PathとStudioのDebug Bindingは別設定です。配布先のパス・アクセス権・ファイルの存在を確認してください。StorageもPackage単位の実行データであり、開発環境の保存値が自動で配布されるわけではありません。

Launchすると、同じMebacoウィンドウ内の専用実行画面に切り替わります。固定ヘッダーの「アプリを終了」からLaunch Setupへ戻ると、選択したLauncherが保持されています。

## 更新時

Projectを変更したら、Buildで新しいRevisionを作り、保存後に同じBundleをReleaseします。Clientでは対象Packageを選んでUpdateから新しい`.mbcapp`を指定します。更新・ダウングレードの確認ダイアログに表示されるRevisionを見て、意図した版か確かめてください。

## 関連リファレンス

- [Release](/reference/elements/release/)、[Bundles](/reference/elements/bundles/)、[Bundle](/reference/elements/bundle/)
- [ResourceとStorage](/guides/resources-storage/)、[保存形式とBundle](/reference/project-files/)
- [Appと共通定義を移す](/guides/transfer/)
