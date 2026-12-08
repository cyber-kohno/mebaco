# ローカルHTTPサーバの仕様と動作確認

デスクトップ版Mebacoの `$httpServer` に関する確定仕様と、現行実装での確認手順。ActionまたはAsync Functionから利用する。

## 確定仕様

- 待受先は `127.0.0.1`。起動時のポートは必須で、範囲は整数の `1`〜`65535`。使用中のポートには `PORT_IN_USE` を返す。停止後は同じポートを再利用できる。
- 管理単位は起動元の実行セッションとポート。起動後は `baseUrl` を返す。テスト実行やランチャーから起動したアプリを閉じると、その実行セッションのサーバが停止する。Mebaco本体を閉じると全サーバが停止する。
- モックAPIだけ、静的ファイルだけ、またはその両方を配信できる。複数ツールを1ポートにまとめる場合は、URLのパスを使い分ける。別ポートで個別に起動する構成も使える。
- 認証は既定で無効。`auth: 'required'` を指定すると、APIと静的ファイルのリクエストにMebacoで発行したBearerトークンを要求する。

## 起動設定

`await $httpServer.start(port, options)` は待受開始後に `{ baseUrl: string }` を返す。1件以上の `routes` または `staticSource` が必要で、両方指定できる。

| 項目 | 必須 | 現行の扱い |
| --- | --- | --- |
| 第1引数 `port` | 必須 | 固定ポート。 |
| `routes` | 任意 | ルートの配列。各項目の `method`、`path`、`handler` は必須。`handler` には同期または非同期の関数を指定する。 |
| `staticSource` | 任意 | `{ resourceId, path }` または `{ assetId, path }`。AppにImport済みのDirectory ResourceかFolder Assetを指定する。`path` はその配下の相対フォルダで、ルートは `'.'`。Folder Assetはサーバー起動時に実行セッション用のフォルダへ展開する。 |
| `hostLabel` | 任意 | 省略時は `http://127.0.0.1:<port>/`。指定時は `http://<hostLabel>.localhost:<port>/`。 |
| `auth` | 任意 | `'required'` または `'none'`。既定は `'none'`。`'required'` はAPIと静的ファイルの両方にBearerトークンを要求する。 |
| `cors.allowedOrigins` | 任意 | 別オリジンから直接呼ぶ場合に許可するオリジンの配列。`http://127.0.0.1:5173` のようにスキーム・ホスト・必要なポートを指定する。パスと末尾の `/` は使用不可。`['*']` は全オリジンを許可する。 |

### 固定URL

`hostLabel` は1〜63文字。ASCIIの英小文字・数字・ハイフンだけを使用でき、先頭と末尾は英小文字または数字とする。先頭が `xn--` の値は使用不可。例では `tools` と `inventory-v2` が有効で、`tools.localhost`、`inventory.v2`、`Tools`、`-tools` は起動時にエラーになる。

`hostLabel: 'tools'` を指定すると、ポート4310では `http://tools.localhost:4310/` になる。待受は `127.0.0.1` のままで、起動時に選んだホスト名宛てのリクエストを受け付ける。

### ルーティングと静的配信

- Commonのコードでは、Projectで定義済みのDirectory ResourceのIDが候補になる。起動時には、実行元のAppがそのResourceをImportしていることを確認する。
- `method` は大文字のHTTPメソッド。 `path` は `/` から始まり、`/items/:id` のようにパスパラメーターを指定できる。固定セグメントには英数字と `-._~` が使える。ルート `/` を除き、末尾の `/` や空のセグメントは指定不可。`handler` はルート定義に直接書ける。定義済みのFunctionを再利用する場合は、起動元のスコープから参照できる `$fn.listItems` などを `handler` に渡せる。
- 登録ルートを静的配信より優先する。登録パスでメソッドが一致しない場合は `405`。`GET` や `HEAD` が登録パスに一致しなければ静的配信を試す。参照先がなければ、認証済みまたは認証不要のリクエストに `404` を返す。
- 静的ルートを `'.'` にした場合、`inventory/index.html` は `/inventory/` で、`report/index.html` は `/report/` で開ける。`/inventory` は `/inventory/` に `308` で転送する。配信対象のツリーには配信してよい成果物を置く。
- Viteのビルドは、配置先に合わせて `base: '/inventory/'` などを設定する。同じ成果物を `/inventory/` と専用ポートの `/` の両方で使う場合は、`base: './'` でJS・CSSのアセット参照を相対化できる。クライアント側ルーターのベースパスも使い方に合わせる。現行版のディレクトリ配信は各ディレクトリの `index.html` に対応し、SPAの任意の下位URLを `index.html` に戻す処理は実装範囲外。

### ハンドラーの入出力

ハンドラーは、`method`、`path`、`params`、`query`、`headers`、`body` を含むリクエストオブジェクトを1つ受け取る。`params` はキーごとの文字列、`query` と `headers` はキーごとの文字列配列。認証用の `Authorization` と `Cookie` はハンドラーに渡らない。本文はJSONまたはUTF-8テキストで、空なら `null`。起動元のActionやFunctionが完了した後も、サーバの稼働中はリクエストごとに同じハンドラーが呼ばれる。

戻り値は `{ status: number, headers?: Record<string, string>, body?: JSON値 }`。非同期のハンドラーはPromiseでこの値を返す。状態コードは `200`〜`599`。文字列の `body` はテキスト、それ以外のJSON値はJSONとして返す。本文の上限は1 MiB、ルートの同時処理は32件。本文読み取りとハンドラーの応答待ちはそれぞれ15秒が上限。応答待ちがタイムアウトしても、すでに始まった処理は継続することがある。

## 管理APIと認証

| API | 戻り値と動作 |
| --- | --- |
| `status(port)` | `{ state, baseUrl }`。`state` は `listening`、`stopping`、`stopped`。自分の実行セッションに対象がなければ `{ state: 'stopped', baseUrl: null }`。 |
| `stop(port)` | `void`。自分が起動した対象を停止し、処理中の接続には最大3秒の猶予を与える。対象が停止済みならそのまま完了する。 |
| `issueToken(port, options?)` | `{ tokenId: string, token: string, expiresAt: string }`。UTCの期限日時を返す。`options.expiresInSeconds` は1〜86400の整数、既定900秒。 |
| `tokenStatus(port, tokenId)` | `{ state, remainingSeconds }`。`state` は `active`、`expired`、`revoked`、`unknown`。稼働中の自分のサーバが対象。 |
| `revokeToken(port, tokenId)` | `void`。指定したトークンを即時失効させる。 |

`tokenId` は状態確認・失効用。秘密値の `token` は発行時に返り、`curl` や別オリジンのフロントが `Authorization: Bearer <token>` で送る。期限切れ、手動失効、サーバ停止で利用できなくなる。トークンを発行し直す際にサーバを再起動する必要はない。

認証なしで同じサーバから画面とAPIを配信する場合、ブラウザは画面を直接開ける。画面からは `fetch('/api/items')` のように相対URLで呼べる。別のWebサイトからの呼び出しを拒否したい場合は、CORSを設定せず、画面の `fetch` が付ける専用ヘッダーをハンドラーで検査する。

別オリジンからブラウザが直接呼ぶ場合は、`cors.allowedOrigins` にフロントのオリジンを指定し、Bearerトークンを渡す。Mebacoが登録済みルートへのCORS事前確認に応答し、`Authorization` と `Content-Type` を許可する。`curl` で直接呼ぶ場合はCORS設定不要。

`cors: { allowedOrigins: ['*'] }` を指定すると、通常のレスポンスと事前確認のレスポンスに `Access-Control-Allow-Origin: *` を返す。ブラウザの `fetch` で `credentials: 'include'` を使う場合、ブラウザはこのワイルドカードを受け付けない。

## 動作確認

### 1. APIとトークン

1. MebacoのAppに `listItems` Functionを作る。引数は、たとえば `method: string` と `path: string` を持つObjectを1つ。戻り値のObject型には `status: number` と商品配列の `body` を定義する。Code Implementationの例は `return { status: 200, body: [{ id: 'A001', name: 'ノート' }] }`。
2. ActionまたはAsync Functionから次の起動処理を呼ぶ。 `baseUrl` は `http://127.0.0.1:4310/` になる。

   ```ts
   return await $httpServer.start(4310, {
     auth: 'required',
     routes: [{ method: 'GET', path: '/api/items', handler: $fn.listItems }],
   })
   ```

3. Mebacoで作ったGUIから `await $httpServer.issueToken(4310, { expiresInSeconds: 900 })` を呼び、`token` をコピーし、`tokenId` を状態表示用に保持する。
4. PowerShell 7.1以降から次の2回を試す。1回目は `401`、2回目は `200` と商品一覧JSONを確認する。

   ```powershell
   curl.exe -i 'http://127.0.0.1:4310/api/items'
   $token = Read-Host 'テスト用トークン' -MaskInput
   "Authorization: Bearer $token" |
     curl.exe -i --header '@-' 'http://127.0.0.1:4310/api/items'
   ```

5. `tokenStatus(4310, tokenId)` で `active` と残り秒数を確認する。短い期限で発行したトークンは期限経過後に `expired`、手動で失効させたものは `revoked` になり、いずれも同じトークンで再度呼ぶと `401` になる。
6. 同じポートで再度起動すると `PORT_IN_USE`。 `await $httpServer.stop(4310)` の後は再起動できる。テスト実行を閉じた場合も接続できなくなることを確認する。

### 2. 名前付きHTTP URLで複数ツールを配信

1. Directory Resource `workspace` をAppにImportし、`inventory/index.html` と `report/index.html` が入った親フォルダにBindingする。
2. 前のサーバを停止し、次の設定で起動する。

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

3. `http://tools.localhost:4310/inventory/` と `http://tools.localhost:4310/report/` を開く。両方の画面が開き、`fetch('/api/items')` が成功することを確認する。
4. 同じResourceで一方を `staticSource.path: 'inventory'`、もう一方を `staticSource.path: 'report'` と指定し、空いている2つのポートで起動する。各サーバの `/` から対応する画面とアセットを読み込めることを確認する。
5. `hostLabel: 'tools.localhost'` で起動すると、ラベルの検証で失敗することを確認する。

### 3. Vite開発時

- プロキシ経由で試す場合は、Viteで `/api/` をMebacoのHTTP URLへ `changeOrigin: true` で転送し、相対URLの `fetch('/api/items')` を試す。`auth: 'required'` の場合は、呼び出しにBearerトークンを付ける。
- 別オリジンから直接呼ぶ確認では、Mebacoの `cors.allowedOrigins` にブラウザで開いているフロントのオリジンを指定し、`auth: 'required'` で起動する。有効なBearerトークンで成功することと、別のオリジンへ変えるとブラウザで読み取れないことを確認する。

## 参照実装

- [スクリプトAPIとIPCの接続](../code/apps/studio/src/system/runtime/http/http-server-runtime.ts)
- [起動・終了](../code/apps/studio/src-tauri/src/http_server/mod.rs)
- [ルーティングと静的配信](../code/apps/studio/src-tauri/src/http_server/dispatch.rs)
- [Bearerトークン](../code/apps/studio/src-tauri/src/http_server/auth.rs)
- [サーバ側の自動テスト](../code/apps/studio/src-tauri/src/http_server/tests.rs)
