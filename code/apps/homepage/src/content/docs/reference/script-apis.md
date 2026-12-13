---
title: スクリプトAPI
description: TypeScriptから呼び出せるMebacoのAPIと、利用条件・詳細仕様への索引。
---

TypeScriptの式やコードから参照できる名前は、AppのImport設定とコードを置く場所で変わります。例えば、外部データへの書き込みや非同期処理を行う場合は、その処理を許可するActionなどに記述します。式の評価やStateを更新できる範囲は[式・コード](/reference/expressions/)を参照してください。

## APIの索引

| 用途 | 参照名 | 主な操作と詳細 |
| --- | --- | --- |
| テキストファイルの読み書き | `$resource.<id>` | `read()`、Read / Writeでの `write(text)`。[Text Resource](/reference/elements/resources/#text-resource) |
| フォルダー内のファイルを扱う | `$resource.<id>` | `list()`、`exists()`、`glob()`、派生Resourceの指定。[Directory Resource](/reference/elements/resources/#directory-resource) |
| SQLiteの照会と更新 | `$resource.<id>` | `query()`、Read / Writeでの `execute()`、`transaction()`。[SQLite Resource](/reference/elements/resources/#sqlite-resource) |
| アプリ内の永続データ | `$storage.keyValue.<id>` | `get()`、`set(value)`。[値の読み書きと初期化](/reference/elements/storage/#値を読み書きする)・[保存範囲](/reference/elements/storage/#保存値が共有される範囲) |
| 同梱ファイルを使う | `$asset.<id>` | `url`、`readText()`。[File AssetのAPI](/reference/elements/assets/#file-assetを画面や処理で使う) |
| ローカルHTTPサーバ | `$httpServer` | `start()`、`stop()`、`status()`、トークンの管理。[ローカルHTTPサーバ](/reference/http-server/) |
| 別のAppを開く | `$transition.<appAccessor>()` | 遷移先Appと起動引数を指定する。[Transitions](/reference/elements/transitions/) |
| ログを出す | `$log` | `debug()`、`info()`、`warn()`、`error()`。[Log Settings](/reference/elements/debug/#log-settings) |

Appが使うResource、Storage、Assetは、[AppのImport](/reference/elements/imports/)で選びます。

ローカルHTTPサーバは、対応するデスクトップ実行環境で、ActionやAsync Functionから起動できます。ルート設定、戻り値とエラー、静的なWeb画面の配信例は[ローカルHTTPサーバ](/reference/http-server/)を参照してください。
