---
title: Resource（ファイル・フォルダー・SQLite）
description: 外部ファイル・フォルダー・SQLiteを利用するためのResource定義、Appへの登録、パスの割り当てとアクセス権限。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

Resourceを使うと、アプリから利用者のファイル、フォルダー、SQLiteデータベースを扱えます。開発ツリーの `Common / Resources` は、これらの定義を追加・管理する場所です。

## Resourceの種類を選ぶ

| 扱う対象 | 追加メニュー | 用途 |
| --- | --- | --- |
| UTF-8のテキストファイル | `Add text file` | 営業時間の案内を読み込む、集計結果をCSVに書き込む。[Text Resource](#text-resource) |
| フォルダー | `Add directory` | 取込先のCSVを探す、処理済みのファイルを整理する。[Directory Resource](#directory-resource) |
| SQLiteデータベースファイル | `Add sqlite` | 商品を条件で検索する、在庫数と入荷履歴を更新する。[SQLite Resource](#sqlite-resource) |

## 共通設定

| 設定する場所 | 決めること |
| --- | --- |
| `Common / Resources` | 何を扱い、どの操作を許すか |
| Appの `Import / Resource Imports` | そのAppから使えるResourceはどれか |
| 開発時の `Resource bindings`、配布後の `Launch Setup` | 実行するPC上のどのファイルやフォルダーを使うか |

### 1. Resourceを定義する

`Common / Resources` を右クリックし、対象に合う種類を選びます。Idはコードで参照する1〜32文字のJavaScript識別子で、Resources内で一意にします。Display Nameは任意で、最大64文字です。ここでは `Add text file` を選び、Idを `messageFile`、Accessを `Read` にして作成します。

### 2. 使うAppのResource Importsに登録する

利用するAppの `Import / Resource Imports` を右クリックして `Modify` を選びます。`Add` で `messageFile` を追加し、「更新」を押します。この登録で、そのAppのActionから `$resource.messageFile` を参照できます。[Resource Importsの仕様](/reference/elements/imports/#resource-imports)

![Update Resource Imports画面。Resources一覧でmessageFileを選んでいる](/images/resource-text-imports.png)

### 3. 実ファイルのパスを割り当てる

**開発中**は、Projectの `Debug / Configurations / Configuration default / Resource bindings` を右クリックし、`Modify` を選びます。`messageFile` の `Path` 欄に、`C:\app-data\message.txt` のように、開きたいファイルの絶対パスをファイル名まで入力して「更新」を押します。Directory Resourceでは対象フォルダーの絶対パスを指定します。通常のPreviewは一覧の先頭にあるDebug Configurationを使います。[Resource Bindingsの仕様](/reference/elements/debug/#resource-bindings)

![Update Resource Bindings画面。messageFileのPath欄にmessage.txtの絶対パスを入力している](/images/resource-text-debug-path.png)

**配布後**は、起動時の `Launch Setup` で、同じResourceに利用者のPC上のパスを割り当てます。開発用と配布用で別のファイルを選んでも、Appのコードでは同じIdを使えます。[配布先での設定手順](/guides/distribute/#clientにインストールして起動する)

### アクセス権限と操作できる範囲

| 設定 | 操作できる範囲 |
| --- | --- |
| **Read（読み取り）** | テキストの読み取り、フォルダー内の検索・一覧取得、SQLiteの照会など |
| **Read / Write（読み取り・書き込み）** | 種類に応じて、テキストの書き込み、ファイルの作成・名前変更・コピー、SQLiteの更新などを追加 |
| **Delete file（ファイル削除）** | [Directory Resource](#directory-resource)で `Read / Write` と併せて許可した場合に、ファイルを削除できる |

Accessの初期値は `Read` です。Resource経由の操作には、Mebacoの設定に加えて、実行するPCのOSで対象にアクセスできることも必要です。

### 参照範囲とパスを確認する

Resource定義の参照グラフでは、Resource Importsと、コードでIDを直接指定した利用箇所を確認できます。対象には `$resource.workspace`、`$resource['workspace']`、`$httpServer.start()` に直接書いた `staticSource.resourceId` が含まれます。

起動時にパスの警告が出た場合は、実行するAppのResource Importsと、対象Resourceに割り当てたパスを確認します。[警告からパス設定を直す手順](/guides/debug/#resourceの開発パスを設定する)

## Text Resource

1つのUTF-8テキストファイルを読み書きします。Pathにはファイル名まで含めた絶対パスを設定します。[Directory Resource](#directory-resource)の `text(path)` から開く場合は、フォルダーを基準とした相対パスを指定します。

| API | 動作 |
| --- | --- |
| `read(encoding?)` | ファイルの内容を文字列で返す |
| `write(text, encoding?)` | 既存ファイルの内容を渡した文字列で置き換える。`Read / Write` で利用可能 |

どちらも非同期です。対応する文字コードは `utf8` で、省略時もUTF-8を使います。書き込み先のファイルは事前に用意します。Directory Resourceからファイルを新規作成する場合は、そのDirectoryに許可された `createFile(path)` を使います。

### テキストを画面に表示する

文字列のState `fileText` を用意し、「読み込む」ボタンのActionから、割り当てたファイルを読みます。

```ts
$state.fileText = await $resource.messageFile.read()
```

Textの式に `$state.fileText` を設定すると、ボタンを押したときにファイルの内容が表示されます。読み書きが失敗するとPromiseが拒否されるため、画面でエラーを案内する場合はActionで処理します。[画面の組み立てからPreviewまでの手順](/guides/resources-storage/#resourceを使う)

### 集計結果をテキストファイルに書き出す

`reportFile` を `Read / Write` で定義し、出力先として用意した空のCSVファイルを割り当てます。次のActionを実行すると、ファイルを開いたときに見出しと集計結果が表示されます。既に内容があるファイルを指定すると、現在の内容も置き換わります。

```ts
await $resource.reportFile.write('商品,在庫数\nノート,12\nペン,8\n')
```

## Directory Resource

Pathに既存のフォルダーの絶対パスを割り当て、コードからはそこを起点とする相対パスでファイルを指定します。例えば、取込フォルダーの中にある複数のCSVを検索し、選んだファイルを開けます。

| 用途 | APIと条件 |
| --- | --- |
| 存在確認・一覧・検索 | `exists(path)`、`list(path?)`、`glob(pattern)`。`list()` はルートの一覧を返す |
| 作成・コピー・名前変更 | `createDir(path)`、`createFile(path)`、`copyFile(from, to)`、`renameFile(from, to)`。`Read / Write` で利用可能 |
| 削除 | `deleteFile(path)`。`Read / Write` と `Delete file` の両方が必要 |
| テキストを開く | `text(path)`。`Allow text file` を有効にし、`Text access` と `Text path pattern` を指定する |
| SQLiteを開く | `sqlite(path)`。`Allow sqlite` を有効にし、`SQLite access` と `SQLite path pattern` を指定する。必要に応じて `Create if missing` を許可する |

`text(path)` と `sqlite(path)` は種類別のAPIを返します。どちらも初期状態では無効で、既定パターンはテキストが `**/*`、SQLiteが `**/*.db` です。個々のファイルの読み書きには、派生したResource側のAccessを適用します。

### 取込フォルダーでCSVを探す

`workspace` のPathに取込フォルダーを指定し、AccessとText accessを `Read`、Allow text fileを有効、Text path patternを `**/*.csv` に設定します。

```ts
const files = await $resource.workspace.glob('**/*.csv')
const csv = await $resource.workspace.text('inventory.csv').read()
```

この例の `inventory.csv` はルート直下にあるファイルです。globでは `*` はパス区切りを越えず、`**` は複数の階層に一致します。

### フォルダーの外に出る操作

Mebacoは操作対象が割り当てたルートの内側にあるかを実行時に検査します。ファイルの指定に絶対パスや `..` は使えません。シンボリックリンク自体を対象とするファイル操作もサポート外です。検索パターンにも絶対パスや親フォルダーへの移動は指定できません。

## SQLite Resource

SQLiteデータベースファイルを開き、SQLで照会・更新します。Pathにはデータベースの絶対パスを指定します。[Directory Resource](#directory-resource)から開く場合は `sqlite(path)` に相対パスを渡します。ファイルがない場合に作成できるのは、`Read / Write` と `Create if missing` を指定し、親フォルダーが存在するときです。テーブルの定義はSQLで行います。

| API | 動作 |
| --- | --- |
| `open()` | SQLiteファイルを開けるか確認する。作成が許可されている場合は、ファイルがなければ作成する |
| `query(sql, parameters?)` | 照会結果を行の配列で返す |
| `execute(sql, parameters?)` | SQLを実行し、`changes` と `lastInsertRowId` を返す。`Read / Write` が必要 |
| `transaction(callback)` | 複数の操作をまとめる。コールバック内で `query`、`execute`、`rollback` を利用できる。`Read / Write` が必要 |

各APIは非同期です。トランザクションは正常終了時にコミットし、例外や `rollback()` の呼び出しでロールバックします。タイムアウトは30秒です。入れ子のトランザクション、SQLによる手動のトランザクション制御、`ATTACH` / `DETACH` は利用できません。

### 在庫数を条件に商品を照会する

`inventoryDb` に `products` テーブルを含む既存のSQLiteファイルを割り当てます。検索条件をSQLの `?` に対応するパラメーターで渡すと、在庫が5個未満の商品を取得できます。この照会には `Read` を使えます。

```ts
const products = await $resource.inventoryDb.query(
  'SELECT name, quantity FROM products WHERE quantity < ?',
  [5],
)
```

パラメーターには `null`、文字列、有限の数値、`Uint8Array` を渡せます。整数はJavaScriptの安全整数範囲に限られます。BLOBは `Uint8Array` として扱い、テキストはUTF-8を使います。

### 在庫数の更新と入荷履歴の追加をまとめる

`inventoryDb` のAccessを `Read / Write` にします。次の例では、商品ID `42` の在庫数を10個増やし、同じ入荷を `receipts` に記録します。履歴の追加に失敗した場合は、在庫数の更新も取り消されます。

```ts
await $resource.inventoryDb.transaction(async (tx) => {
  const result = await tx.execute(
    'UPDATE products SET quantity = quantity + ? WHERE id = ?',
    [10, 42],
  )
  if (result.changes !== 1) throw new Error('対象の商品が見つかりません。')
  await tx.execute(
    'INSERT INTO receipts (product_id, quantity) VALUES (?, ?)',
    [42, 10],
  )
})
```

## 関連項目

- [Resource Imports](/reference/elements/imports/#resource-imports)
- [Resource Bindings](/reference/elements/debug/#resource-bindings)
- [ResourceとStorageガイド](/guides/resources-storage/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="resources" />
<ElementReferenceEvidence kind="text-resource" />
<ElementReferenceEvidence kind="directory-resource" />
<ElementReferenceEvidence kind="sqlite-resource" />
