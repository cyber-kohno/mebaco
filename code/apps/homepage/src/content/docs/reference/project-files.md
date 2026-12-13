---
title: 保存形式とBundle
description: 編集・移行・配布に使うファイルの違いと、BundleのRevision、読み込み・更新の条件を説明します。
---

このページでは、開発中のProjectを保存するファイル、別のProjectに定義を移すファイル、完成したアプリを配布するファイルの違いを説明します。ファイルに含まれる内容と開ける条件、配布したBundleをClientで更新するときの判定を確認できます。

画面を操作しながら進める場合は、[Appと共通定義を移す](/guides/transfer/)と[アプリを配布する](/guides/distribute/)を参照してください。

| 形式 | 用途 |
| --- | --- |
| `.mbc` | [Projectを保存し、開発画面で編集を続ける](#projectファイルと世代の互換性) |
| `.mbcexp` | [Appや共通定義を別のProjectへ移す](#project間のインポートとエクスポート) |
| `.mbcapp` | [配布用BundleをClientにインストールして実行する](#clientのインストールと更新) |
| `.exe` | [Bundleを埋め込んだWindows実行ファイルから起動する](#windows実行ファイルの出力条件) |

## Projectファイルと世代の互換性

`.mbc` はApp、共通定義、Bundleの設定など、開発中のProjectを保存する形式です。ZIPアーカイブに `project.json`、Assetの内容、ファイル形式や世代を記録する `manifest.json` を収録します。

Manifestには形式名 `mebaco`、保存した製品のバージョン `appVersion`、保存構造の世代 `schemaGen`、実行APIの世代 `apiGen` が記録されます。開けるかどうかは世代の組み合わせで決まります。現行の実装はSchema Gen 3、API Gen 1です。

| ファイルの世代 | 開くときの動作 |
| --- | --- |
| Schema Gen・API Genがともに一致する | Projectのルートとツリーの構造を検査し、Assetを読み込んで開く |
| Schema Genが古く、API Genが一致する | 対応する移行経路で変換する。現行の経路はGen 1 → 2 → 3とGen 2 → 3。変換結果は別の `.mbc` に保存し、改めて開く |
| Schema Genが新しい、またはAPI Genが異なる | 読み込みを拒否する |

通常の保存は、保存先が決まっていれば同じファイルに書き込みます。保存先がない場合や別名保存を選んだ場合は、保存ダイアログで保存先を指定します。Resourceの参照先ファイルとStorageの保存値はそれぞれ別に管理されます。[Resource](/reference/elements/resources/)・[Storage](/reference/elements/storage/)

## Project間のインポートとエクスポート

`.mbcexp` は、別のProjectで再利用したいAppや共通定義を持ち出す形式です。ZIPアーカイブに `manifest.json` と `data.json` を収録します。形式名は `mebaco-export`、形式バージョンは `1` です。

取り込み先の開発環境が対応するSchema Gen・API Genと、選んだ取り込み操作の種別（`app` または `common-declare`）に一致する必要があります。収録される依存関係と、取り込み時の重複の扱いは種別によって変わります。

**Appを移す場合**は、選んだAppに加え、特定できる遷移先App、参照する共通定義、ResourceとStorageの定義、該当Assetの内容が含まれます。取り込み先に同じ内容の共通定義があれば再利用します。AppのIdが衝突する場合、共通定義の内容が異なる場合、参照が解決できない場合は取り込みを中止します。

**Common / Declaresを移す場合**は、Constants、Styles、Types、Functions、Componentsが対象です。参照はCommon / Declares内で解決できる必要があり、取り込み先で定義のIdが衝突すると中止します。移行元に `.mbc` を指定することもでき、対応する古いSchema Genは読み込み時に変換されます。

Resourceの参照先ファイルやフォルダ、Storageの保存済みデータは個別に移します。取り込みに成功した変更は1回の編集として反映され、Undoでまとめて戻せます。[Appと共通定義を移す](/guides/transfer/)

## BundleとRevision

### Bundleで配布範囲を決める

Bundleは、Projectの中からどのLauncherを配布するかを決める設定です。例えば、在庫一覧と集計レポートを一緒に届けるには、両方のLauncherを一つのBundleに登録します。選んだLauncherを起点に、配布に必要なAppやResourceが決まります。

**Targets** タブでは配布するLauncherを選び、**Dependency preview** で配布対象のAppとResourceを確認できます。[配布範囲が決まる仕組み](/reference/elements/bundle/#参照とスコープ)

![Bundle作成画面のTargetsタブ。左で在庫一覧と集計レポートを選ぶと、右のDependency previewに対象Appが2件表示される。](/images/distribution-bundle.png)

### RevisionでBuild時点の内容を確認する

Buildは配布内容を検証し、初回はRevision 1を記録します。次にBuildしたときは、配布内容が変わっていれば新しいRevisionを記録し、同じ内容であれば現在のRevisionを使います。結果はBundleの **Revision** タブで確認できます。

![Bundle編集画面のRevisionタブ。初回Build後のGeneration 1、Content hash、Built atが表示されている。](/images/distribution-bundle-revision.png)

| 表示名 | 確認できること |
| --- | --- |
| Generation | Revision番号。配布内容の変更をBuildするたびに1増える |
| Content hash | Build時点の配布内容を識別する値。Release時の内容照合やClientの更新判定に使う |
| Built at | そのRevisionを記録した日時 |

出力にはBuild済みのRevisionと、未保存の変更がないProjectが必要です。現在の配布内容と記録済みのContent hashが異なる場合は、再BuildしてProjectを保存してから出力します。[Buildから出力までの手順](/guides/distribute/#3-buildしてrevisionを作る)

### 配布用ファイルの収録内容

`.mbcapp` はBundleの配布内容を収録したZIPアーカイブです。形式名は `mebaco-app`、形式バージョンは `1` です。Windows実行ファイルを出力する場合は、配布用Bundleが `.exe` に埋め込まれます。

| 収録内容 | 用途 |
| --- | --- |
| `manifest.json` | 形式・世代、更新対象を識別するBundleの内部ID、Revision情報、Launcher・App・Resourceの件数 |
| `module.json` | Launcher、対象App、共通定義やResourceの定義など、実行に使う構成 |
| 対象Assetの内容 | アプリと一緒に届ける画像などのファイルデータ |

Resourceの参照先ファイルやフォルダは、配布先で割り当てます。Storageの保存値は実行環境ごとに管理されます。[Resource](/reference/elements/resources/)・[Storage](/reference/elements/storage/)

## Clientのインストールと更新

Clientはパッケージの形式、Schema Gen・API Gen、Manifestと収録内容の対応、Content hashを検査します。`.mbcapp` のSchema Gen・API Genは、どちらもClientと一致する必要があります。

ClientはBundleの内部IDで更新対象を特定し、GenerationとContent hashで処理を決めます。

| 更新ファイルの状態 | Clientの扱い |
| --- | --- |
| Bundleの内部IDが異なる | 更新対象として拒否する |
| GenerationとContent hashが同じ | 変更せず、現在のインストールを維持する |
| Generationが同じでContent hashが異なる | Revisionの競合として拒否する |
| Generationが大きい | 更新する |
| Generationが小さい | ダウングレードの確認後に更新する |

更新後もインストールID、表示名、更新先にも存在するResourceのパス割り当てを引き継ぎます。追加されたResourceはLaunch Setupでパスを指定します。Storageはパッケージの実行データとして別に保存されます。[配布後にClientで起動する手順](/guides/distribute/#clientにインストールして起動する)

### Clientのショートカット起動

ショートカットはインストール済みのパッケージとLauncherを指定してClientの実行画面を開きます。直接起動には、対象のパッケージとLauncherが見つかり、Resourceの割り当てなどの起動条件を満たしている必要があります。

## Windows実行ファイルの出力条件

Windows版の開発環境でBundle Runnerを使い、配布用BundleをWindows x64用の `.exe` に埋め込みます。起動先にはWebView2が必要です。通常は `.exe` を開くとLaunch Setupが表示され、Launcherを選択して必要なResourceを割り当てます。

| Releaseオプション | 動作と条件 |
| --- | --- |
| `--exe` | Windows実行ファイルとして書き出す |
| `--icon <asset-id>` | EXEとウィンドウのアイコンにCommonの[File Asset](/reference/elements/assets/#asset)を指定する。空でない8 MiB以下のファイルで、1辺256〜2048 pxの正方形の静止PNG、または1辺256 px以下の正方形画像を1枚以上含むICOを使える |
| `--direct-launch` | Launch Setupを省略して起動する。Bundle内のLauncherが1つで、遷移先を含む配布対象AppにResource依存がない場合に使える |

`--icon` と `--direct-launch` は `--exe` と一緒に指定し、併用できます。[Windows実行ファイルの出力手順](/guides/distribute/#windows実行ファイルを出力する)・[コマンドの書式](/reference/command-console/)
