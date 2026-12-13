---
title: ResourceとStorage
description: ファイルやSQLiteを扱うResourceと、アプリの設定を保存するStorageを使い分け、Appに登録して動かします。
---

## データの持ち主と使い方で選ぶ

利用者が指定する場所からファイルやデータベースを開いたり、その場所に処理結果を書き出したりするときは **Resource** を使います。前回の表示設定のように、アプリが次の起動まで覚えておく値は **Storage** に保存します。Storageの保存先はMebacoが管理します。

在庫管理アプリなら、同じ画面の中でも、データごとに次のように使い分けられます。

| やりたいこと | 選ぶ機能 |
| --- | --- |
| 表計算ソフトで作ったCSVを読み込む。集計結果をテキストに書き出す | [Text Resource](/reference/elements/resources/#text-resource) |
| 取込フォルダーから複数のファイルを探す。処理済みのファイルを整理する | [Directory Resource](/reference/elements/resources/#directory-resource) |
| 商品を条件で検索する。在庫数や入荷履歴を保存する | [SQLite Resource](/reference/elements/resources/#sqlite-resource) |
| 前回の並び順や表示列を、次の起動時に復元する | [Storage](/reference/elements/storage/) |
| いま入力中の検索語を使って、画面の一覧を絞り込む | [State](/reference/elements/state/) |

## 定義・Import・パスの役割

Resourceを使う準備は3段階です。たとえば、在庫Appの `inventoryFile` でCSVを扱う場合は、次のように設定します。

1. **ProjectにResourceを定義する。** `Common / Resources` に `inventoryFile` を作り、ファイルの種類と、読み取りや書き込みのどこまでを許すかを決めます。
2. **使うAppのResource Importsに登録する。** Projectの定義から、このAppが使うResourceを選ぶ操作です。在庫Appに登録すると、そのAppのコードで `$resource.inventoryFile` を参照できます。もう一つのAppでも使うなら、そのAppにも登録します。配布用Bundleもこの登録をもとに、配布するAppが必要とするResourceの定義を集めます。[Resource Imports](/reference/elements/imports/#resource-imports)
3. **実行する環境でパスを割り当てる。** 開発中はDebugのResource Bindingでテスト用のCSVを選び、配布後は起動設定で利用者のCSVを指定します。同じResource Idのまま、環境ごとに別のファイルを使えます。[Resource Bindings](/reference/elements/debug/#resource-bindings)

Storageでは、`Common / Storage` に「並び順」のような **Key Value** を定義し、使うAppの **Storage Imports** に登録します。登録した項目はそのAppの `$storage.keyValue` から参照できます。実際の保存先はMebacoが決めるため、パスの割り当ては不要です。[Storage Imports](/reference/elements/imports/#storage-imports)

## Resourceを使う

利用者がテキストエディターで管理する営業時間の案内を、アプリで表示します。ボタンを押すたびに `message.txt` を読み込み、Stateを経由してTextに表示します。

### 1. テキストファイルとAppを準備する

1. テキストエディターに次の1行を入力し、UTF-8の `message.txt` として手元のフォルダーに保存します。

   ```text
   週末の営業時間は10時から17時です。
   ```

2. Studioで新規Projectを作り、`Apps` の `Add app` でId `text-reader` のAppを追加します。Main Componentの自動生成では「はい」を選びます。Appの追加やPreviewの操作は[最初のProject](/start/first-project/)でも確認できます。
3. `Common / Resources` を右クリックし、`Add text file` を選びます。`Create Text File Resource` でIdを `messageFile` にし、Accessは `Read` のまま「作成（Create）」を押します。

### 2. Resource ImportsでAppに追加する

`text-reader / Import / Resource Imports` を右クリックし、`Modify` を選びます。`Update Resource Imports` で `Add` を押し、一覧の行で `messageFile` が選ばれていることを確認して「更新（Update）」を押します。これで `text-reader` のActionから `$resource.messageFile` を参照できます。

![Update Resource Imports画面。Resources一覧でmessageFileを選択している](/images/resource-text-imports.png)

### 3. Debugでファイルのパスを設定する

Projectの `Debug / Configurations / Configuration default / Resource bindings` を右クリックし、`Modify` を選びます。`messageFile` の `Path` 欄に、手順1で保存した `message.txt` の絶対パスをファイル名まで入力し、「更新（Update）」を押します。

![Update Resource Bindings画面。messageFileのPath欄にmessage.txtの絶対パスを入力している](/images/resource-text-debug-path.png)

通常のPreviewは、一覧の先頭にあるDebug ConfigurationのResource Bindingを使います。この手順では新規Projectの `default` を使います。Clientへ配布した後は、Packageの起動設定で利用者の環境に合わせてパスを設定します。

### 4. 読み込みボタンと表示欄を作る

1. `Main / Local store / States` を右クリックし、`Add state` を選びます。Idを `fileText`、Value Typeを `string`、Initialは `Set Value` で固定値 `未読み込み` にします。
2. `Main / Elements` に `button` のTagを作り、その子に固定値 `読み込む` のTextを追加します。続けて、`button` と同じ階層に `p` のTagを作り、その子のTextを式モードにして `$state.fileText` を入力します。TagとTextの追加操作は[UIを組み立てる](/guides/build-ui/)を参照してください。
3. [Styleを適用する](/guides/style-app/)の手順で、`font-size` が `16px` のStyle `preview-text` を作り、`button` と `p` の両方に適用します。
4. `button` の `Modify` を開き、`Attribute` タブの `Add Event` で `click` を設定します。`TypeScript Action` に次のコードを入力し、「更新（Update）」を押します。

```ts
try {
  $state.fileText = await $resource.messageFile.read()
} catch {
  $state.fileText = 'ファイルを読み込めませんでした。'
}
```

`read()` はUTF-8のテキストを非同期で読み込みます。読み込みが完了すると、Textの式が参照している `fileText` が更新されます。

### 5. Previewで読み込みを確認する

`text-reader` Appを選択して `T → run → Enter` でPreviewを開きます。最初は「未読み込み」と表示されます。「読み込む」を押すと、その表示が `message.txt` の1行に変わります。

![StudioのPreview。「読み込む」ボタンの下にmessage.txtの内容「週末の営業時間は10時から17時です。」が表示されている](/images/resource-text-preview.png)

テキストエディターで営業時間を変更してファイルを保存し、もう一度「読み込む」を押します。表示が更新されれば、アプリが利用者のファイルから最新の内容を取得できています。

読み込みに失敗した場合は、`messageFile` がAppのResource Importsにあることと、`default` の `Path` が実在するUTF-8ファイルを指していることを確認します。

### フォルダーやSQLiteを使う場合

- **テキストを書き出す。** 例えば、検索結果を利用者が開けるCSVとして出力します。書き込み先のファイルを用意し、そのパスをText Resourceに割り当てて、`Read / Write` を選ぶと、書き込み処理を追加できます。[Text Resource](/reference/elements/resources/#text-resource)
- **フォルダーの中から対象を選ぶ。** 例えば、月ごとのCSVを取込フォルダーで検索し、選ばれたファイルを開きます。Directory Resourceにフォルダーを割り当てると、一覧の取得、存在確認、パターン検索ができます。名前変更、コピー、作成、削除には操作に応じた権限を設定します。フォルダーの中身をTextやSQLiteとして扱うには、対応する機能と対象ファイルのパターンを設定します。[Directory Resource](/reference/elements/resources/#directory-resource)
- **データベースを検索・更新する。** 例えば、SQLiteの商品テーブルから在庫の少ない商品を取り出します。照会だけなら `Read`、入荷で在庫数を変えるなら `Read / Write` を選びます。在庫数の更新と入荷履歴の追加をまとめて反映するにはトランザクションを使います。[SQLite Resource](/reference/elements/resources/#sqlite-resource)

## Storageを使う

在庫一覧の並び順を切り替え、Previewを開き直しても前回の表示に戻る例です。確認用に2商品を用意し、名前順と更新日順で表示順が変わるようにします。

### 1. Key Valueを定義する

Projectに `inventory-view` Appを追加し、Main Componentを作ります。`Common / Storage` を右クリックし、`Add key value` で次の項目を作ります。

| 項目 | 設定 |
| --- | --- |
| Id | `inventorySortOrder` |
| Value Type | `string` |
| Initial | `Set Value` で `name` |

`name` は名前順、`updated` は更新日が新しい順を表します。保存値がまだない場合、最初の読み込みでInitialの `name` が使われます。

### 2. AppへImportする

`inventory-view / Import / Storage Imports` を右クリックして `Modify` を選びます。`Add` で `inventorySortOrder` を選び、「更新（Update）」を押します。これで、このAppのコードから `$storage.keyValue.inventorySortOrder` を使えます。

### 3. 表示を作り、開いたときに設定を読む

1. Mainの `Local store / States` に、文字列のState `sortOrder` を追加します。Initialは固定値 `name` にします。
2. Mainの `Elements` に `p` のTagと、その子のTextを置きます。Textを式モードに切り替え、次の式を入力します。

```ts
$state.sortOrder === 'updated'
  ? '更新日順：ボールペン → A4ノート'
  : '名前順：A4ノート → ボールペン'
```

3. Mainの `Local store / Effects` に `Add effect` でEffectを追加します。Dependenciesを空にし、Actionタブに次のコードを書きます。画面を開いたときに保存値を読み込み、表示に使うStateへ戻します。[Effectの設定手順](/reference/elements/effect/#配置場所と操作)

```ts
$state.sortOrder = await $storage.keyValue.inventorySortOrder.get()
```

### 4. 並び順を切り替えて保存する

Mainに `button` のTagと固定値「並び順を切り替える」のTextを追加します。ボタンの `click` Actionに次のコードを書きます。ボタンと一覧のTagには、Resourceの例と同じように文字サイズを設定します。

```ts
const nextOrder = $state.sortOrder === 'name' ? 'updated' : 'name'
await $storage.keyValue.inventorySortOrder.set(nextOrder)
$state.sortOrder = nextOrder
```

Storageへの保存が完了してからStateを更新するので、画面に切り替え結果が表示された時点で次の起動に使う値が保存されています。

### 5. Previewを開き直して確認する

1. `inventory-view` をPreviewで開きます。初回は「名前順：A4ノート → ボールペン」と表示されます。
2. ボタンを押し、「更新日順：ボールペン → A4ノート」に変わることを確認します。
3. Previewを閉じ、同じProjectの同じAppを開き直します。ボタンを押す前から更新日順になっていれば、保存値が復元されています。

配布時の保存範囲や保存項目を変更する際の条件は、[保存値が共有される範囲](/reference/elements/storage/#保存値が共有される範囲)・[Idや型を変更するとき](/reference/elements/storage/#idや型を変更するとき)を参照してください。

## 関連項目

- [スクリプトAPIの索引](/reference/script-apis/)
- [デバッグする](/guides/debug/)
- [アプリを配布する](/guides/distribute/)
