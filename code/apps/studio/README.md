# Svelte + TS + Vite

This template should help get you started developing with Svelte and TypeScript in Vite.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Svelte](https://marketplace.visualstudio.com/items?itemName=svelte.svelte-vscode).

## Need an official Svelte framework?

Check out [SvelteKit](https://github.com/sveltejs/kit#readme), which is also powered by Vite. Deploy anywhere with its serverless-first approach and adapt to various platforms, with out of the box support for TypeScript, SCSS, and Less, and easily-added support for mdsvex, GraphQL, PostCSS, Tailwind CSS, and more.

## Technical considerations

**Why use this over SvelteKit?**

- It brings its own routing solution which might not be preferable for some users.
- It is first and foremost a framework that just happens to use Vite under the hood, not a Vite app.

This template contains as little as possible to get started with Vite + TypeScript + Svelte, while taking into account the developer experience with regards to HMR and intellisense. It demonstrates capabilities on par with the other `create-vite` templates and is a good starting point for beginners dipping their toes into a Vite + Svelte project.

Should you later need the extended capabilities and extensibility provided by SvelteKit, the template has been structured similarly to SvelteKit so that it is easy to migrate.

**Why `global.d.ts` instead of `compilerOptions.types` inside `jsconfig.json` or `tsconfig.json`?**

Setting `compilerOptions.types` shuts out all other types not explicitly listed in the configuration. Using triple-slash references keeps the default TypeScript setting of accepting type information from the entire workspace, while also adding `svelte` and `vite/client` type information.

**Why include `.vscode/extensions.json`?**

Other templates indirectly recommend extensions via the README, but this file allows VS Code to prompt the user to install the recommended extension upon opening the project.

**Why enable `allowJs` in the TS template?**

While `allowJs: false` would indeed prevent the use of `.js` files in the project, it does not prevent the use of JavaScript syntax in `.svelte` files. In addition, it would force `checkJs: false`, bringing the worst of both worlds: not being able to guarantee the entire codebase is TypeScript, and also having worse typechecking for the existing JavaScript. In addition, there are valid use cases in which a mixed codebase may be relevant.

**Why is HMR not preserving my local component state?**

HMR state preservation comes with a number of gotchas! It has been disabled by default in both `svelte-hmr` and `@sveltejs/vite-plugin-svelte` due to its often surprising behavior. You can read the details [here](https://github.com/rixo/svelte-hmr#svelte-hmr).

If you have state that's important to retain within a component, consider creating an external store which would not be replaced by HMR.

```ts
// store.ts
// An extremely simple external store
import { writable } from 'svelte/store'
export default writable(0)
```
## Windows向けのBundle書き出し

Windows版Studioの `npm run tauri -- build` は、Windows x64向けの実行専用テンプレートもビルドします。`tauri dev` でEXE書き出しを試す場合は、Studioを起動する前に `npm run build:bundle-runner` を実行してください。いずれも `code/apps/studio` で実行します。

Studioのターミナルで `build <bundle-id>` を実行し、プロジェクトを保存してから `release <bundle-id> --exe` を実行します。従来の `release <bundle-id>` は `.mbcapp` を保存します。

Bundle の `Display name` を設定すると、書き出した EXE のウィンドウタイトルに表示されます。空欄の場合は Bundle の ID を使います。表示名だけを変更した場合は、プロジェクトを保存して再出力すれば反映されます。

`release <bundle-id> --exe --icon <asset-id>` を使うと、エクスプローラーに表示するEXEと、起動したウィンドウのタイトルバーに同じアイコンを設定できます。`<asset-id>` は `Common > Assets` に表示される File Asset の Id です。対応するファイルは8 MiB以下の静止PNG（正方形で1辺256〜2048 px）とICO（正方形で1辺256 px以下の画像を1枚以上）です。静止PNGからは16・32・48・256 pxのアイコンを生成します。アイコンは保存ダイアログを開く前に検証されます。

書き出したEXEは、WebView2導入済みのWindows x64で起動できます。起動するとLauncher設定画面が開きます。Resourceのファイルやフォルダは、配布先PCの画面で選びます。設定とStorageの既定の保存先は `%LOCALAPPDATA%\<bundleId>` です。管理画面で別の空フォルダを選ぶと、設定とStorageがコピーされ、以降はそのフォルダに保存されます。Resourceの実体は設定したパスに残ります。

`release <bundle-id> --exe --direct-launch` で書き出すと、起動時にアプリがウィンドウ内全体に表示されます。BundleにLauncherが1つだけ含まれ、遷移先のAppを含めてResource依存がない場合に使えます。`--icon` と併用でき、オプションの順序は自由です。終了にはWindowsのウィンドウを閉じるボタンを使います。

設定済みのLauncherは **Create Shortcut** から `.lnk` を作成できます。`.lnk` を開くと、指定されたLauncherが直接起動します。ショートカットは作成時のEXEの場所を参照するため、EXEを移動・改名した場合は、移動先で作り直してください。

同じBundle EXEは複数起動でき、Resource設定とStorageを共有します。複数のアプリでHTTPサーバーを起動する場合は、各サーバーに別々のポートを指定してください。

## 入門ガイドのスクリーンショット

依存関係を `npm ci --prefix code` で用意し、Microsoft Edgeが入った環境でリポジトリのルートから実行します。

```powershell
npm --prefix code/apps/studio run capture:docs -- first-project
```

`code/apps/studio/target/docs-screenshots/first-project/` に `project-tree.png` と `counter-preview.png` が出力されます。日本語のStudioで入門ガイドのProjectを組み立て、Command Consoleの `run` でPreviewを開きます。Counterが `0 → 1 → 2 → 3` と変化したことを確認してから両方の画像を書き出します。

Chromeを使う場合は、実行前にPowerShellで `$env:MEBACO_TEST_BROWSER_CHANNEL = 'chrome'` を設定します。

トップページの画像を更新するには `npm --prefix code/apps/studio run capture:docs -- properties-editor` を実行します。`data/properties-editor.mbc` をStudioで開き、開発ツリーの文言を撮影用に置き換えます。開発ツリーと、変換を実行したPreviewを `code/apps/homepage/public/images/` に出力します。

MCPガイドの画像は `npm --prefix code/apps/studio run capture:docs -- mcp` で同じ画像フォルダーに出力します。Studioの画面と読み取り処理を使い、撮影用のセッションと診断情報はブラウザー内で用意します。

配布ガイドの画像は `npm --prefix code/apps/studio run capture:docs -- distribute` で出力します。サンプルのBundleを作成してビルドし、生成したパッケージをブラウザー内のClientで開きます。

移行ガイドの画像は `npm --prefix code/apps/studio run capture:docs -- transfer` で出力します。Appと共通定義をそれぞれ書き出して空のProjectに取り込み、結果を撮影します。書き出したファイルは撮影中のブラウザーが保持します。

Component再利用ガイドの画像は `npm --prefix code/apps/studio run capture:docs -- reuse-components` で出力します。Panelの定義と、同じPanelに異なる見出しと本文を渡したPreviewを撮影します。

Styleガイドの画像は `npm --prefix code/apps/studio run capture:docs -- style` で出力します。Propertiesを設定し、同じStyleを適用したTagをPreviewで撮影します。
