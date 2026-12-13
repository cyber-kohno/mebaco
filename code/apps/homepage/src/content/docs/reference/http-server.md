---
title: ローカルHTTPサーバ
description: Mebacoの実行セッションでHTTP APIとビルド済みWebアプリを配信します。
---

`$httpServer` はデスクトップ版のActionまたはAsync Functionから呼び出します。待受は `127.0.0.1` 固定です。指定ポートが使用中の場合は `PORT_IN_USE` を返します。プレビューやアプリの実行を閉じると、そのセッションが起動したサーバも停止します。

## 起動と設定

```ts
return await $httpServer.start(4310, {
  hostLabel: 'tools',
  staticSource: { resourceId: 'workspace', path: '.' },
  routes: [{
    method: 'GET',
    path: '/api/items',
    handler: () => ({ status: 200, body: [{ id: 'A001', name: 'ノート' }] }),
  }],
})
```

戻り値の `baseUrl` をブラウザで開きます。この例では `http://tools.localhost:4310/` です。

| 項目 | 説明 |
| --- | --- |
| `port` | 第1引数。必須で、1〜65535の整数。 |
| `routes` | メソッド、パス、ハンドラー関数を持つルートの配列。パスには `/items/:id` のようにパラメーターを指定できます。 |
| `staticSource` | AppにImport済みのDirectory Resourceを `resourceId`、[Folder Asset](/reference/elements/assets/#folder-assetをローカルhttpサーバで使う)を `assetId` で指定します。どちらか一方を選び、`path` に配信する相対フォルダを指定します。`.` は選んだフォルダのルートです。 |
| `hostLabel` | URLに名前を付けます。`.localhost` はMebacoが付けます。1〜63文字で、小文字ASCII、数字、内側のハイフンを使えます。`xn--` で始まる名前はエラーになります。省略時のURLは `http://127.0.0.1:<port>/` です。 |
| `auth` | `required` または `none`。既定は `none` です。`required` はAPIと静的ファイルの両方にBearerトークンを要求します。 |
| `cors.allowedOrigins` | 別オリジンから直接呼ぶ場合に、呼び出し元のオリジンを列挙します。`['*']` で全オリジンを許可できます。省略時は別オリジンへの許可を返しません。 |

ルート1件以上、または `staticSource` が必要です。両方指定した場合はルートが優先されます。静的配信では、ディレクトリURLの末尾に `/` を補って `index.html` を配信します。たとえば `workspace/inventory/index.html` は `/inventory/` です。Viteでビルドする場合は `base` を `/inventory/` などに合わせます。ルートのパスが一致してメソッドが違う場合は `405`、見つからない場合は `404` です。

## ハンドラーの入出力

ハンドラーはリクエストオブジェクトを1つ受け取ります。`method`、`path`、`params`、`query`、`headers`、`body` が利用できます。パスパラメーターは文字列、クエリとヘッダーはキーごとの文字列配列です。本文にはJSONとUTF-8テキストを使用でき、省略時は `null` です。

ハンドラーは `{ status, headers?, body? }` を返します。文字列の `body` はテキスト、その他のJSON値はJSONとして返します。同期関数と非同期関数を指定できます。既存のFunctionを呼ぶ場合は、たとえば次のように書けます。

```ts
handler: request => $fn.listItems(request)
```

APIのリクエスト本文は最大1 MiB、同時処理はサーバごとに32件、ハンドラーの応答待ちは15秒までです。HTTPタイムアウト後も、すでに始まった処理は継続することがあります。

## ブラウザからの利用とBearer認証

上の例では `auth` を省略しているので、ブラウザで静的画面を直接開き、画面の `fetch('/api/items')` から同じサーバのAPIを利用できます。

Bearer認証を使う場合は `auth: 'required'` を指定し、Mebacoで作ったGUIのActionなどからトークンを発行します。

| API | 動作 |
| --- | --- |
| `issueToken(port, { expiresInSeconds?: number })` | `{ tokenId, token, expiresAt }` を返します。既定900秒で、1〜86400秒を指定できます。 |
| `tokenStatus(port, tokenId)` | `{ state, remainingSeconds }` を返します。状態は `active`、`expired`、`revoked`、`unknown` のいずれかです。 |
| `revokeToken(port, tokenId)` | トークンを失効させます。 |
| `status(port)` | `{ state, baseUrl }` を返します。状態は `listening`、`stopping`、`stopped` のいずれかです。 |
| `stop(port)` | サーバを停止し、トークンを失効させます。 |

`tokenId` はMebacoでの管理用です。呼び出し側は `Authorization: Bearer <token>` に発行された `token` を指定します。

Viteの開発サーバからAPIを呼ぶ場合は、Viteのプロキシで `/api/` をMebacoのHTTP URLへ `changeOrigin: true` で転送できます。ブラウザからMebacoへ直接呼ぶ場合は、`cors.allowedOrigins` に開発サーバのオリジンを指定します。
