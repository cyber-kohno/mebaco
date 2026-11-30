---
title: ローカルHTTPサーバ
description: Mebacoの実行セッションでFunctionとビルド済みWebアプリを配信します。
---

`$httpServer` はデスクトップ版のActionまたはAsync Functionから呼び出します。待受は `127.0.0.1` 固定です。指定ポートが使用中の場合は `PORT_IN_USE` を返します。プレビューやアプリの実行を閉じると、そのセッションが起動したサーバも停止します。

## 起動と設定

```ts
return await $httpServer.start(4310, {
  hostLabel: 'tools',
  static: { resourceId: 'workspace', path: '.' },
  routes: [{ method: 'GET', path: '/api/items', handler: 'listItems' }],
})
```

戻り値の `baseUrl` をブラウザで開きます。この例では `https://tools.localhost:4310/` です。

| 項目 | 説明 |
| --- | --- |
| `port` | 第1引数。必須で、1〜65535の整数。 |
| `routes` | メソッド、パス、Appから参照できるFunction IDの配列。パスには `/items/:id` のようにパラメーターを指定できます。 |
| `static` | AppにImport済みのDirectory ResourceのIDと、配信する相対フォルダ。`.` はResourceのルートを表します。 |
| `hostLabel` | 指定時はHTTPSを使用し、`.localhost` はMebacoが付けます。1〜63文字で、小文字ASCII、数字、内側のハイフンを使えます。`xn--` で始まる名前はエラーになります。省略時のURLは `http://127.0.0.1:<port>/` です。 |
| `auth` | `required` または `none`。ルートがあるサーバは既定で `required`、静的配信だけの場合は既定で `none`。認証付き静的配信はHTTPSが必要です。 |
| `cors.allowedOrigins` | 別オリジンから直接呼ぶ場合に、そのブラウザのオリジンを列挙します。省略時は別オリジンへの許可を返しません。 |
| `devProxyOrigin` | 開発時に認証ページとAPIをHTTPSのViteプロキシ経由で使う場合のオリジン。同じ `hostLabel` と別ポートを指定します。 |

ルート1件以上、または `static` が必要です。両方指定した場合はルートが優先されます。静的配信では、ディレクトリURLの末尾に `/` を補って `index.html` を配信します。たとえば `workspace/inventory/index.html` は `/inventory/` です。Viteでビルドする場合は `base` を `/inventory/` などに合わせます。ルートのパスが一致してメソッドが違う場合は `405`、見つからない場合は `404` です。

## HTTPS証明書を設定する

Mebacoのアプリ設定ディレクトリ配下に `http-server-tls/<ホスト名>/cert.pem` と `http-server-tls/<ホスト名>/key.pem` を配置します。Windowsの標準構成では、上の例の証明書は `%APPDATA%\com.mebaco.studio\http-server-tls\tools.localhost\cert.pem` です。証明書には `tools.localhost` をSANとして含め、利用するブラウザで発行元を信頼できるように設定します。秘密鍵はこの設定ディレクトリで管理し、静的配信フォルダやProjectに入れないでください。

## Functionの入出力

Functionはリクエストオブジェクトを1つ受け取ります。`method`、`path`、`params`、`query`、`headers`、`body` が利用できます。パスパラメーターは文字列、クエリとヘッダーはキーごとの文字列配列です。本文にはJSONとUTF-8テキストを使用でき、省略時は `null` です。Functionの引数型には、`method` と `path` を文字列として持つObjectなど、処理で参照する項目を定義します。

Functionは `{ status, headers?, body? }` を返します。文字列の `body` はテキスト、その他のJSON値はJSONとして返します。たとえば `listItems` のCode Implementationは、次のように書けます。

```ts
return { status: 200, body: [{ id: 'A001', name: 'ノート' }] }
```

業務APIの本文サイズは1 MiB、同時処理はサーバごとに32件、Function応答の待機は15秒までです。HTTPタイムアウト後も、Functionがすでに開始した処理は継続することがあります。

## 認証とGUIの操作

同一オリジンの静的画面では、Mebacoが初回アクセスを承認画面に案内します。Mebacoで開発したGUIは `await $httpServer.listPendingApprovals(port)` で保留中の要求を取得し、利用者がブラウザに表示されたIDを確認してから `await $httpServer.approve(port, requestId)` で許可します。承認後にブラウザがセッションCookieを受け取り、画面からは `fetch('/api/items')` でAPIを利用できます。複数ツールでアクセスを分ける場合は、ツールごとに異なる `hostLabel` を使います。

`curl` や別オリジンのフロントに渡すトークンは、Mebacoで作ったGUIのActionなどから発行します。

| API | 動作 |
| --- | --- |
| `issueToken(port, { expiresInSeconds?: number })` | `{ tokenId, token, expiresAt }` を返します。既定900秒で、1〜86400秒を指定できます。 |
| `tokenStatus(port, tokenId)` | `{ state, remainingSeconds }` を返します。状態は `active`、`expired`、`revoked`、`unknown` のいずれかです。 |
| `revokeToken(port, tokenId)` | トークンを失効させます。 |
| `status(port)` | `{ state, baseUrl }` を返します。状態は `listening`、`stopping`、`stopped` のいずれかです。 |
| `stop(port)` | サーバを停止し、トークンとブラウザセッションを失効させます。 |

`tokenId` はMebacoでの管理用です。呼び出し側は `Authorization: Bearer <token>` に発行された `token` を指定します。

Viteでブラウザ承認を確認する場合は、たとえば Vite を `https://tools.localhost:5173` で起動し、Mebacoの `devProxyOrigin` にこのオリジンを設定します。Viteから `/_mebaco/` と `/api/` をMebacoのHTTPS URLに `changeOrigin: true` で転送し、Vite側で `/_mebaco/login?next=/` を開くと承認を開始できます。Vite側でも転送先の証明書を信頼する設定が必要です。
