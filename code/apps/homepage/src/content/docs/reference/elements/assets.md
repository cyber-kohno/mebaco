---
title: Asset（ファイル・フォルダー）
description: Projectに同梱するアセットの取り込み、Appへの登録、実行時の読み込みと配布。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## Assetでできること

Assetは、ロゴ画像や初期表示に使うJSON、ビルド済みのWeb画面などを、アプリと一緒に配布するために使います。選んだ時点の内容がProjectに取り込まれるため、実行するPCで元ファイルのパスを割り当てる必要はありません。利用者が持つファイルの最新内容を扱う場合は[Resource](/reference/elements/resources/)を使います。

開発ツリーでは `Common / Assets` にアセットを並べます。ファイルやフォルダーを取り込む単位が **Asset**、そのAppで利用するものを選ぶ設定が **Asset Imports** です。

| 用途 | 選ぶ種類 | Appでの使い方 |
| --- | --- | --- |
| ロゴや挿絵を表示する | File | 画像の `src` やStyleにURLを指定する |
| 初期表示に使うカテゴリ一覧をJSONで同梱する | File | テキストとして読み込み、処理で使う |
| HTML・CSS・JavaScriptをまとめて同梱する | Folder | ローカルHTTPサーバの静的配信元に指定する |

## Asset

### 1. ファイルやフォルダーを取り込む

`Common / Assets` を右クリックして `Add Asset` を選びます。ロゴ画像ならIdを `logo`、Typeを `File` にして、`Upload file` から `logo.svg` を選び、「作成（Create）」を押します。

| 項目 | 内容 |
| --- | --- |
| Id | Assets内で一意のJavaScript識別子。1〜32文字で、コードから参照するときに使う |
| Type | 画像・テキストなど1ファイルなら `File`、ディレクトリ一式なら `Folder` |
| Contents | `Upload file` または `Upload folder` でPC上の対象を選ぶ。Folderは取り込んだフォルダー内の相対パスの階層を保持する |

取り込み後は、Contentsで名前とSHA-256を確認できます。

![Update Asset画面。Idがlogo、TypeがFileで、Contentsに取り込んだlogo.svgの名前とSHA-256が表示されている](/images/asset-file-settings.png)

### 取り込んだ内容を差し替える

Assetの `Modify` を開き、Contentsのファイル名の左にある削除ボタンで取り込み済みの内容をクリアします。新しいファイルを選んで「更新」を押すと、同じAssetを登録したAppで新しい内容を使えます。Typeを変更するときも、先に内容をクリアします。

取り込み容量の上限は、初期設定ではFileが1件64 MiB、Folderが1件あたり合計64 MiBです。設定タブで種類ごとに変更できます。Folderは内部のファイルとサブフォルダーを合わせて10,000件まで取り込めます。シンボリックリンクを含むフォルダーは取り込めません。

## 使うAppに登録する

### 2. Asset Importsで利用対象を選ぶ

対象Appの `Import / Asset Imports` を右クリックして `Modify` を選びます。`Add` を押し、Assets欄で `logo` を選んで「更新（Update）」を押します。同じ画像やフォルダーを複数のAppで使う場合は、各Appに登録します。ComponentやStyleでも、実行中のAppが登録したAssetを参照できます。[Asset Importsの設定とBuild時の検証](/reference/elements/imports/#asset-imports)

![Update Asset Imports画面。Assets欄でlogoを選択している](/images/asset-imports-settings.png)

## File Assetを画面や処理で使う

登録したFile Assetは `$asset.<id>` から参照できます。

| API | 用途 |
| --- | --- |
| `url` | 実行セッション内で使えるURLを同期で取得する。画像の表示やCSSからの参照に使う |
| `readText(encoding?)` | 内容を文字列として非同期で読み込む。文字コードの既定値はUTF-8で、デコードできない内容はエラーになる |

### ロゴ画像を表示する

AppのComponentに `img` Tagを追加します。`Modify / Attribute` で `src` を追加して式モードを選び、次の式を設定します。

```ts
$asset.logo.url
```

Appを対象とするLauncherを用意し、開発タブのランチャー一覧から起動して、ロゴが表示されることを確認します。[ランチャー一覧から起動する](/guides/debug/#ランチャー一覧から起動する)

Styleの `background-image` で使う場合は、式 `` `url("${$asset.logo.url}")` `` を指定します。取得したURLは実行セッションの画面表示に使います。

### JSONを読み込んで画面に使う

例えば、内容が `["文具", "消耗品"]` の `categories.json` を、Id `categories` のFile Assetとして取り込み、AppのAsset Importsで選択します。カテゴリを表示するために文字列配列のState `categories` を用意し、ボタンのActionなどで次を実行します。

```ts
$state.categories = JSON.parse(await $asset.categories.readText())
```

Textの式に `$state.categories.join('、')` を設定すると、読み込んだカテゴリが「文具、消耗品」と表示されます。

## Folder AssetをローカルHTTPサーバで使う

1. `index.html` と関連ファイルが入ったビルド済みの `dist` フォルダーを、Id `webApp` のFolder Assetとして取り込みます。
2. 対象AppのAsset Importsで `webApp` を登録します。
3. 開発タブのランチャー一覧からAppを起動し、次のコードを設定したActionでローカルHTTPサーバを開始します。

```ts
const server = await $httpServer.start(4310, {
  staticSource: { assetId: 'webApp', path: '.' },
})
$log.info(server.baseUrl)
```

`assetId` は設定画面のId、`path` は取り込んだフォルダーを基準とする配信元です。`.` はフォルダーのルートを指します。ログに出たURLを同じPCのブラウザーで開き、`index.html` が表示されることを確認します。[HTTPサーバの起動と設定](/reference/http-server/#起動と設定)

## 保存と配布

ファイルの内容はProjectの `.mbc` に保存されます。配布時は、配布対象AppがAsset Importsで選んだAssetの定義と内容がBundleに含まれます。登録済みのAssetが見つからない場合や内容が空の場合は、BundleのBuildでエラーになります。[Bundleの配布範囲](/reference/elements/bundle/#参照とスコープ)

Windows実行ファイル自体のアイコンを指定する場合は、CommonのFile Assetを出力時に指定します。[実行ファイルのアイコンの条件](/reference/project-files/#windows実行ファイルの出力条件)

## 表示・読み込みができないとき

- **画像が表示されない場合**は、実行しているAppのAsset Imports、AssetのTypeとContents、`src` の式で使うIdを確認します。
- **Command Consoleの `run` で開いたプレビューで表示されない場合**は、開発タブのランチャー一覧からAppを起動して確認します。
- **元ファイルを編集した内容が表示されない場合**は、AssetのContentsを差し替えます。配布先へ反映する場合は、Projectを保存してBundleを再Buildし、出力し直します。
- **ブラウザーでページが開けない場合**は、Folder AssetをAppに登録したかと、`staticSource.path` が `index.html` のある階層を指すかを確認します。

## 関連項目

- [Asset Imports](/reference/elements/imports/#asset-imports)
- [スクリプトAPI](/reference/script-apis/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="assets" />
<ElementReferenceEvidence kind="asset" />
