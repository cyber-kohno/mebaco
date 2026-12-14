# Homepage作業の引継ぎ

## 別環境で最初に確認すること

このメモを書いた時点では、homepageの本文、撮影スクリプト、掲載画像に未コミットの変更があります。別環境へ移すときは、下記のファイルが作業ツリーに揃っていることを `git status --short` で確認してください。Gitから取得する場合は、これらを含むコミットを使います。

- `code/apps/homepage/` の本文・設定と、`public/images/` の掲載用PNG 14枚
- `code/apps/studio/scripts/capture-*.mjs`、`studio-browser.mjs`、`code/apps/studio/tests/docs-browser/` の撮影用コード
- Studioの `package.json` と `package-lock.json`、npm workspaceの `code/package-lock.json`
- トップページの再撮影に使う `data/properties-editor.mbc`。執筆時点では未追跡です。手元の作業ツリーでも確認してください。
- このメモ `docs/HOMEPAGE_HANDOFF.md`

## Homepageの場所と起動

homepageはAstro + Starlightで、本文は [`code/apps/homepage/src/content/docs/`](../code/apps/homepage/src/content/docs/) にあります。サイドバーは [`astro.config.mjs`](../code/apps/homepage/astro.config.mjs)、共通CSSは [`src/styles/site.css`](../code/apps/homepage/src/styles/site.css) にあります。

リポジトリのルートで実行します。Node.js 24.13.1で確認しています。

```powershell
npm ci --prefix code
npm --prefix code run dev:homepage
npm --prefix code run check:docs
npm --prefix code run build:homepage
```

`dev:homepage` は開発サーバーを起動します。検証コマンドは別のターミナルから実行できます。静的ビルドの出力先は `code/apps/homepage/dist/` です。Astroの生成物である `.astro/` にも追跡済みファイルがあるため、ビルド前後の差分では本文や画像と区別してください。既存の作業ツリーに生成物の差分がある場合は、別のチェックアウトや必要なソースを複製した検証用ディレクトリでビルドできます。

## ヘッドレス撮影

撮影は、Vite上で製品と同じStudioのSvelte画面を起動し、Playwrightで操作します。Windows版StudioやComputer Useの起動は不要です。PlaywrightはStudioの開発依存に含まれ、既定ではインストール済みのMicrosoft Edgeをヘッドレスで起動します。Chromeを使う場合はPowerShellで `$env:MEBACO_TEST_BROWSER_CHANNEL = 'chrome'` を設定します。別にインストールしたPlaywrightを使う場合は `MEBACO_PLAYWRIGHT_MODULE` にそのエントリーポイントのfile URLを設定できます。

```powershell
npm --prefix code/apps/studio run capture:docs -- first-project
npm --prefix code/apps/studio run capture:docs -- properties-editor
npm --prefix code/apps/studio run capture:docs -- mcp
npm --prefix code/apps/studio run capture:docs -- distribute
npm --prefix code/apps/studio run capture:docs -- transfer
npm --prefix code/apps/studio run capture:docs -- reuse-components
npm --prefix code/apps/studio run capture:docs -- style
```

各コマンドはPNGを2枚生成し、出力先を表示します。`first-project` だけは `code/apps/studio/target/docs-screenshots/first-project/` に出力します。ガイドの画像を更新する場合は、生成した `project-tree.png` と `counter-preview.png` を、それぞれ `code/apps/homepage/public/images/first-project-tree.png` と `first-project-counter-preview.png` にコピーします。ほかのコマンドは公開用の `code/apps/homepage/public/images/` に直接出力します。

| 撮影対象 | 掲載ページ | 公開用PNG |
| --- | --- | --- |
| `first-project` | [最初のProject](../code/apps/homepage/src/content/docs/start/first-project.md) | `first-project-tree.png`、`first-project-counter-preview.png` |
| `properties-editor` | [トップページ](../code/apps/homepage/src/content/docs/index.mdx) | `studio-development-tree.png`、`studio-app-preview.png` |
| `mcp` | [MCP・AI連携](../code/apps/homepage/src/content/docs/mcp/index.md) | `mcp-session-published.png`、`mcp-connection-diagnostics.png` |
| `distribute` | [アプリを配布する](../code/apps/homepage/src/content/docs/guides/distribute.md) | `distribution-bundle.png`、`distribution-launch-setup.png` |
| `transfer` | [Appと共通定義を移す](../code/apps/homepage/src/content/docs/guides/transfer.md) | `transfer-app-tree.png`、`transfer-common-declares.png` |
| `reuse-components` | [Componentを再利用する](../code/apps/homepage/src/content/docs/guides/reuse-components.md) | `reuse-panel-tree.png`、`reuse-panel-preview.png` |
| `style` | [Styleを適用する](../code/apps/homepage/src/content/docs/guides/style-app.md) | `style-properties.png`、`style-tag-preview.png` |

トップページの機能紹介で使う次の画像は、`npm --prefix code/apps/studio run capture:docs -- <撮影対象>` で `code/apps/homepage/public/images/` に1枚ずつ出力します。

| 撮影対象 | 公開用PNG | 撮影内容 |
| --- | --- | --- |
| `home-action-completion` | `home-action-completion.png` | ボタンのclickイベントでStateの `count` を補完するエディター |
| `home-style-formula` | `home-style-formula.png` | `background-color` の値を式で指定したStyleのProperties |
| `home-mcp-edit` | `home-mcp-result-tree.png` | 撮影用のMCP通信でStudioの編集処理を呼び出し、「変換結果」を追加した開発ツリー |

ブラウザーが起動できないときは、Edgeまたは指定したブラウザーが実行環境にあることと、環境が子プロセスとローカルのViteサーバーを許可していることを確認します。元のWindows環境ではCodexの通常の隔離実行でEdgeが起動できず、撮影コマンドを隔離の外で実行して確認しました。初回はViteの依存関係準備が終わるまで時間がかかることがあります。

## 新しい画面を撮る手順

1. [`capture-docs.mjs`](../code/apps/studio/scripts/capture-docs.mjs) に撮影対象を登録します。既存の `capture-*-guide.mjs` と [`studio-browser.mjs`](../code/apps/studio/scripts/studio-browser.mjs) を流用すると、Viteの起動、ヘッドレスEdge、Command Consoleでのコマンド実行を共通にできます。
2. [`tests/docs-browser/`](../code/apps/studio/tests/docs-browser/) に撮影用のサンプルProjectを用意します。通常の編集・Previewは実装本体を使います。OSのファイルダイアログやMCP通信など、ブラウザー内で扱えないTauri IPCは撮影用データで応答させます。MCPの画像はサンプルセッションで実際のStudio読み取り処理を通し、配布画像はブラウザー内で作ったBundleをClientに読み込ませています。
3. 言語・画面サイズを固定し、見せたいタブや状態をPlaywrightで開きます。目的の表示を確認してから撮影し、生成したPNGを目視します。Previewの既定の文字サイズは `0` のため、CounterやPanelの例のように、ガイドと撮影用Projectの両方で表示に必要なStyleを設定します。
4. 公開用PNGを `public/images/` に置き、対応する操作の直後から `/images/<ファイル名>.png` を参照します。代替テキストには、読者がその手順で確認する状態を書きます。静的ビルド後は、本文の該当位置に画像への参照があり、`dist/images/` にPNGが含まれることを確認します。

トップは紹介文の右隣に2枚を縦積みし、小さい画面では1列になります。キャプションは「開発画面」「Mebacoで開発したアプリ」です。開発ツリー内の固有名は撮影用の表示に差し替えています。下段では `data/properties-editor.mbc` のアプリを実際に実行し、元の文言と変換結果を表示しています。

## ガイドとリファレンスの役割

- ガイドには、具体的な作業の準備、操作、結果の確認を記載します。操作に必要な設定値やコマンドは例に含めます。
- リファレンスには、設定項目、コマンドやAPIの書式、既定値、利用条件、互換性を記載します。複数の要素にまたがる仕様は機能のまとまりで掲載します。
- 機能台帳の `page` は案内先、`reference` は仕様を掲載するページと見出しです。網羅チェックでは要素の掲載先と分けて、配布・保存・移行、Command Consoleと対象APIの仕様の掲載先を確認します。

## 実装と文書を照合するとき

- `npm --prefix code run check:docs` はStudioのElement Registryと要素台帳を照合します。各要素種別に説明先を登録し、ページを共有するときは、台帳の `pageKind` に掲載先、`section` にMarkdownの見出しを指定します。例えば `apps` はAppページの `Apps` 節を指します。統合前のURLから、その節へのリダイレクトも台帳から生成します。機能台帳は [`docs/bak/homepage-feature-catalog.mjs`](bak/homepage-feature-catalog.mjs) を参照します。
- 自動照合の対象は全要素種別の説明先、指定された見出し、種別ごとの根拠コンポーネントと根拠ファイルです。コンテナなど、親の操作と一緒に説明すると理解しやすいものは同じページにまとめます。本文の操作や互換性は、Studio／MCPの現行実装と個別に照合します。MCPの製品バージョンと通信世代の正本は [`code/release/studio-mcp.json`](../code/release/studio-mcp.json) です。
- ブラウザーで再現した画面は操作説明用です。Windowsのネイティブダイアログ、EXEの出力と配布先での起動、外部AIクライアントから実際のStudioへの接続は、必要に応じてデスクトップ版で確認します。ダウンロード・互換性・リリースノートの公開情報もリリース時に確認してください。
