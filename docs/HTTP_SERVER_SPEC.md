# ローカルHTTPサーバの仕様と動作確認

デスクトップ版Mebacoの `$httpServer` に関する確定仕様と、現行実装での確認手順。ActionまたはAsync Functionから利用する。

## 確定仕様

- 待受先は `127.0.0.1`。起動時のポートは必須で、範囲は整数の `1`〜`65535`。使用中のポートには `PORT_IN_USE` を返す。停止後は同じポートを再利用できる。
- 管理単位は起動元の実行セッションとポート。起動後は `baseUrl` を返す。テスト実行やランチャーから起動したアプリを閉じると、その実行セッションのサーバが停止する。Mebaco本体を閉じると全サーバが停止する。
- モックAPIだけ、静的ファイルだけ、またはその両方を配信できる。複数ツールを1ポートにまとめる場合は、URLのパスを使い分ける。別ポートで個別に起動する構成も使える。
- 保護対象のAPIは、Mebacoで発行したBearerトークンか、同一オリジンのブラウザセッションで利用する。トークンの発行・失効とブラウザの承認は、開発者がMebacoで作る画面からAPIを呼んで行う。

## 起動設定

`await $httpServer.start(port, options)` は待受開始後に `{ baseUrl: string }` を返す。1件以上の `routes` または `static` が必要で、両方指定できる。

| 項目 | 必須 | 現行の扱い |
| --- | --- | --- |
| 第1引数 `port` | 必須 | 固定ポート。 |
| `routes` | 任意 | Functionに結び付けるルートの配列。各項目の `method`、`path`、`handler` は必須。 |
| `static` | 任意 | `{ resourceId, path }`。両項目が必須。AppにImport済みのDirectory Resourceのスクリプト上のIDと、その配下の相対フォルダを指定する。Resourceルートは `'.'`。 |
| `hostLabel` | 任意 | 省略時は `http://127.0.0.1:<port>/`。指定時は `https://<hostLabel>.localhost:<port>/`。 |
| `auth` | 任意 | `'required'` または `'none'`。既定はルートがあれば `'required'`、静的配信のみなら `'none'`。認証付きの静的配信には `hostLabel` とHTTPS証明書の設定が必要。 |
| `cors.allowedOrigins` | 任意 | 別オリジンから直接呼ぶ場合に許可するオリジンの配列。`http://127.0.0.1:5173` のようにスキーム・ホスト・必要なポートを指定する。パス、末尾の `/`、ワイルドカードは使用不可。 |
| `devProxyOrigin` | 任意 | Vite経由でブラウザ承認を試す場合に使う。認証付き静的サーバと同じ `hostLabel`、別ポートのHTTPSオリジンを指定する。 |

### 固定URLとHTTPS

`hostLabel` は1〜63文字。ASCIIの英小文字・数字・ハイフンだけを使用でき、先頭と末尾は英小文字または数字とする。先頭が `xn--` の値は使用不可。例では `tools` と `inventory-v2` が有効で、`tools.localhost`、`inventory.v2`、`Tools`、`-tools` は起動時にエラーになる。

Mebacoのアプリ設定ディレクトリ配下で、組み立てられたホスト名に証明書と秘密鍵を割り当てる。Windows標準構成で `hostLabel: 'tools'` を使う場合の配置は次のとおり。

```text
%APPDATA%\com.mebaco.studio\http-server-tls\tools.localhost\cert.pem
%APPDATA%\com.mebaco.studio\http-server-tls\tools.localhost\key.pem
```

証明書のSANには `tools.localhost` を含め、利用するブラウザが証明書の発行元を信頼できるようにする。`hostLabel` を指定した起動は、証明書や秘密鍵の欠落・形式不正、証明書のホスト名不一致で失敗する。証明書と秘密鍵は実行端末の設定で管理する。

### ルーティングと静的配信

- `method` は大文字のHTTPメソッド。 `path` は `/` から始まり、`/items/:id` のようにパスパラメーターを指定できる。固定セグメントには英数字と `-._~` が使える。ルート `/` を除き、末尾の `/` や空のセグメントは指定不可。`/_mebaco` 以下はブラウザ承認用。 `handler` は起動元のAppから参照できるFunction ID。
- 登録ルートを静的配信より優先する。登録パスでメソッドが一致しない場合は `405`。`GET` や `HEAD` が登録パスに一致しなければ静的配信を試す。参照先がなければ、認証済みまたは認証不要のリクエストに `404` を返す。
- 静的ルートを `'.'` にした場合、`inventory/index.html` は `/inventory/` で、`report/index.html` は `/report/` で開ける。`/inventory` は `/inventory/` に `308` で転送する。配信対象のツリーには配信してよい成果物を置く。
- Viteのビルドは、配置先に合わせて `base: '/inventory/'` などを設定する。同じ成果物を `/inventory/` と専用ポートの `/` の両方で使う場合は、`base: './'` でJS・CSSのアセット参照を相対化できる。クライアント側ルーターのベースパスも使い方に合わせる。現行版のディレクトリ配信は各ディレクトリの `index.html` に対応し、SPAの任意の下位URLを `index.html` に戻す処理は実装範囲外。

### Functionの入出力

Functionは、`method`、`path`、`params`、`query`、`headers`、`body` を含むリクエストオブジェクトを1つ受け取る。引数のObject型には参照するプロパティを定義する。 `params` はキーごとの文字列、`query` と `headers` はキーごとの文字列配列。認証用の `Authorization` と `Cookie` はFunctionに渡らない。本文はJSONまたはUTF-8テキストで、空なら `null`。

戻り値は `{ status: number, headers?: Record<string, string>, body?: JSON値 }`。状態コードは `200`〜`599`。文字列の `body` はテキスト、それ以外のJSON値はJSONとして返す。本文の上限は1 MiB、ルートの同時処理は32件。本文読み取りとFunctionの応答待ちはそれぞれ15秒が上限。応答待ちがタイムアウトしても、すでに始まったFunctionの処理は継続することがある。

## 管理APIと認証

| API | 戻り値と動作 |
| --- | --- |
| `status(port)` | `{ state, baseUrl }`。`state` は `listening`、`stopping`、`stopped`。自分の実行セッションに対象がなければ `{ state: 'stopped', baseUrl: null }`。 |
| `stop(port)` | `void`。自分が起動した対象を停止し、処理中の接続には最大3秒の猶予を与える。対象が停止済みならそのまま完了する。 |
| `issueToken(port, options?)` | `{ tokenId: string, token: string, expiresAt: string }`。UTCの期限日時を返す。`options.expiresInSeconds` は1〜86400の整数、既定900秒。 |
| `tokenStatus(port, tokenId)` | `{ state, remainingSeconds }`。`state` は `active`、`expired`、`revoked`、`unknown`。稼働中の自分のサーバが対象。 |
| `revokeToken(port, tokenId)` | `void`。指定したトークンを即時失効させる。 |
| `listPendingApprovals(port)` | `{ requestId: string, remainingSeconds: number }[]`。稼働中の自分のサーバの承認待ち要求を返す。 |
| `approve(port, requestId)` | `void`。指定したブラウザ要求を承認する。期限切れや不明な要求はエラー。 |

`tokenId` は状態確認・失効用。秘密値の `token` は発行時に返り、`curl` や別オリジンのフロントが `Authorization: Bearer <token>` で送る。期限切れ、手動失効、サーバ停止で利用できなくなる。トークンを発行し直す際にサーバを再起動する必要はない。

ブラウザから保護された静的ページを最初に開くと、Mebacoが `/_mebaco/login` に案内する。ブラウザの **Request access** で要求を作り、Mebacoで作ったGUIに表示した要求IDと照合して承認する。要求は2分間有効。承認後に有効期間8時間のセッションCookieが発行され、ブラウザは元の画面へ戻る。フロントは通常の `fetch('/api/items')` で呼べる。複数ツールを同じオリジンで配信する構成ではログインを共有できる。認証を分ける場合はツールごとに異なる `hostLabel` を使う。

別オリジンからブラウザが直接呼ぶ場合は、`cors.allowedOrigins` にフロントのオリジンを指定し、Bearerトークンを渡す。Mebacoが登録済みルートへのCORS事前確認に応答し、`Authorization` と `Content-Type` を許可する。`curl` で直接呼ぶ場合はCORS設定不要。

## 動作確認

### 1. APIとトークン

1. MebacoのAppに `listItems` Functionを作る。引数は、たとえば `method: string` と `path: string` を持つObjectを1つ。戻り値のObject型には `status: number` と商品配列の `body` を定義する。Code Implementationの例は `return { status: 200, body: [{ id: 'A001', name: 'ノート' }] }`。
2. ActionまたはAsync Functionから次の起動処理を呼ぶ。 `baseUrl` は `http://127.0.0.1:4310/` になる。

   ```ts
   return await $httpServer.start(4310, {
     routes: [{ method: 'GET', path: '/api/items', handler: 'listItems' }],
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

### 2. HTTPSで複数ツールを配信

1. 上記の証明書を用意する。Directory Resource `workspace` をAppにImportし、`inventory/index.html` と `report/index.html` が入った親フォルダにBindingする。
2. 前のサーバを停止し、次の設定で起動する。Mebacoで作ったGUIに `listPendingApprovals` と `approve` を呼ぶ操作を用意する。

   ```ts
   return await $httpServer.start(4310, {
     hostLabel: 'tools',
     static: { resourceId: 'workspace', path: '.' },
     routes: [{ method: 'GET', path: '/api/items', handler: 'listItems' }],
   })
   ```

3. `https://tools.localhost:4310/inventory/` を開き、ブラウザとMebacoのGUIで要求IDを照合して承認する。在庫画面が開くことを確認する。
4. 同じブラウザで `https://tools.localhost:4310/report/` を開く。承認済みの間はそのまま画面が開き、両ツールから `fetch('/api/items')` が成功することを確認する。
5. 同じResourceで一方を `static.path: 'inventory'`、もう一方を `static.path: 'report'` と指定し、空いている2つのポートで起動する。各サーバの `/` から対応する画面とアセットを読み込めることを確認する。ブラウザ認証を分ける場合は、別々の `hostLabel` と対応する証明書を使う。
6. `hostLabel: 'tools.localhost'` と証明書未設定の有効な `hostLabel` を、それぞれ空いているポートで試す。前者はラベルの検証で、後者は証明書の読み込みで失敗することを確認する。

### 3. Vite開発時

- プロキシ経由でブラウザ承認まで試す場合は、Viteを `https://tools.localhost:5173` で起動し、Mebacoの `devProxyOrigin` にそのオリジンを指定する。Viteでは `/_mebaco/` と `/api/` をMebacoのHTTPS URLへ `changeOrigin: true` で転送する。Vite側で証明書を信頼できる状態にし、`/_mebaco/login?next=/` を開いて承認してから、相対URLの `fetch('/api/items')` を試す。
- 別オリジンから直接呼ぶ確認では、Mebacoの `cors.allowedOrigins` にブラウザで開いているフロントのオリジンを指定する。有効なBearerトークンで成功することと、別のオリジンへ変えるとブラウザで読み取れないことを確認する。

## 参照実装

- [スクリプトAPIとIPCの接続](../code/apps/studio/src/system/runtime/http/http-server-runtime.ts)
- [起動・終了・HTTPS設定](../code/apps/studio/src-tauri/src/http_server/mod.rs)
- [ルーティングと静的配信](../code/apps/studio/src-tauri/src/http_server/dispatch.rs)
- [トークンとブラウザ承認](../code/apps/studio/src-tauri/src/http_server/auth.rs)
- [サーバ側の自動テスト](../code/apps/studio/src-tauri/src/http_server/tests.rs)
