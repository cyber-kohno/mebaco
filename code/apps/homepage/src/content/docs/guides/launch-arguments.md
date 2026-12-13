---
title: 起動引数でテスト環境と本番環境を切り替える
description: 同じ在庫管理Appを2つのLauncherから開き、データベースの接続先と管理操作の表示を切り替えます。
---

在庫管理Appをテストするときはテスト用のデータベースを使い、運用するときは本番用につなぎます。Appが起動引数を受け取るようにしておくと、画面や処理を共通にしたまま、接続先や管理操作の表示を起動元から指定できます。Launcherごとに値を保存しておけば、環境ごとの設定ファイルを選ぶように切り替えられます。

この例では、同じ `inventory` Appに次の2つのLauncherを作ります。

| Launcher | App | `dbTarget` | `adminMode` | 用途 |
| --- | --- | --- | --- | --- |
| `test` | `inventory` | `test` | `true` | テストDBを使い、管理操作の表示を確認する |
| `production` | `inventory` | `production` | `false` | 本番DBを使う通常運用向けの設定で開く |

`adminMode` は管理操作を画面に出すかを指定するフラグです。管理者権限が必要な処理では、ログインした利用者の権限やDB・API側のアクセス権を処理の実行時に確認します。

## 1. Appに起動引数を追加する

1. Projectの `Apps` を右クリックして `Add app` を選び、Id `inventory` のAppを作ります。Main Componentの自動生成で「はい」を選ぶと、Mainが作られて最初の画面としてEntryに登録されます。[Mainを自動登録する画面](/reference/elements/entry/#appの追加時にmainを自動登録する)
2. `inventory / Launch / Arguments` を右クリックし、`Add argument` で `dbTarget`（`string`）と `adminMode`（`boolean`）を作ります。各Launcherで値を明示的に選ぶよう、両方とも `Use Default Value` をオフにします。

![Studioのinventory AppのLaunch / ArgumentsにdbTargetとadminModeが並んでいる](/images/reference-launch-options-tree.png)

## 2. Mainで起動引数を読む

Appが受け取った値は、Mainの式から `$launch` で直接読めます。

1. `Main / Elements` に `p` のTagを追加し、その子にTextを置きます。Textを式モードに切り替え、次を入力して作成します。

   ```ts
   'DB 接続先: ' + $launch.dbTarget + ' / 管理操作: ' + ($launch.adminMode ? '表示' : '非表示')
   ```

2. [Styleを適用する](/guides/style-app/)の手順で `environment-status` を作り、`font-size` と `margin` をどちらも `20px` にして `p` に適用します。

## 3. Launcherで起動引数を指定する

Projectの `Launchers` を右クリックし、`Add launcher` を選びます。どちらのLauncherも `App` で `inventory` を選びます。上の表に従い、`dbTarget` には固定値を引用符なしで入力し、`adminMode` は選択欄から `true` または `false` を選びます。

![テスト用Launcher。Appはinventory、dbTargetはtest、adminModeはtrue](/images/launch-arguments-launcher.png)

![本番用Launcher。Appはinventory、dbTargetはproduction、adminModeはfalse](/images/launch-arguments-production-launcher.png)

## 4. Launcherを指定してPreviewを開く

開発ツリーで `inventory` を選び、`T` でTerminalを開きます。`run test` で「DB 接続先: test / 管理操作: 表示」が出ます。Previewを閉じ、同じAppで `run production` を実行すると「DB 接続先: production / 管理操作: 非表示」に変わります。このPreviewでは、DBへの接続前に、起動設定がAppへ届いたことを確認します。

![run testのPreview。DB接続先がtest、管理操作が表示になっている](/images/launch-arguments-preview.png)

![run productionのPreview。DB接続先がproduction、管理操作が非表示になっている](/images/launch-arguments-production-preview.png)

## 接続先と管理画面の表示に使う

実際にSQLiteの接続先を切り替える場合は、同じテーブル構成を持つDBファイルを2つ用意します。CommonのResourcesでSQLite Resourceを2件定義し、`inventory` へ `testDb` と `productionDb` としてImportします。StudioのDebugでは、テスト用Resourceに `inventory-test.sqlite`、本番用Resourceに `inventory-production.sqlite` のパスを割り当てます。DBの設定手順は[SQLite Resource](/reference/elements/resources/#sqlite-resource)と[ResourceとStorage](/guides/resources-storage/#フォルダーやsqliteを使う場合)を参照してください。

例えばMainの読み込みボタンのActionでは、`dbTarget` を確認してから使用するResourceを選びます。次の例は、両DBに `items` テーブルがある場合の読み取りです。

```ts
const target = $launch.dbTarget;
if (target !== 'test' && target !== 'production') {
  throw new Error('未対応のDB接続先です');
}
const database = target === 'test' ? $resource.testDb : $resource.productionDb;
const rows = await database.query('SELECT id, name FROM items');
```

管理用の操作欄を表示する場合は、[Conditional](/reference/elements/conditional/)に式 `$launch.adminMode` を設定し、その条件が成立する枝に管理用ボタンなどを置きます。

関連する設定は[起動引数](/reference/elements/launch-argument/)、[Launcher](/reference/elements/launcher/)、[Entry](/reference/elements/entry/)を参照してください。
