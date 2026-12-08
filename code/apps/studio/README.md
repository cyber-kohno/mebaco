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

書き出したEXEは、WebView2導入済みのWindows x64で起動できます。起動するとLauncher設定画面が開きます。Resourceのファイルやフォルダは、配布先PCの画面で選びます。設定とStorageの既定の保存先は `%LOCALAPPDATA%\<bundleId>` です。管理画面で別の空フォルダを選ぶと、設定とStorageがコピーされ、以降はそのフォルダに保存されます。Resourceの実体は設定したパスに残ります。

設定済みのLauncherは **Create Shortcut** から `.lnk` を作成できます。`.lnk` を開くと、指定されたLauncherが直接起動します。ショートカットは作成時のEXEの場所を参照するため、EXEを移動・改名した場合は、移動先で作り直してください。

同じBundle EXEは複数起動でき、Resource設定とStorageを共有します。複数のアプリでHTTPサーバーを起動する場合は、各サーバーに別々のポートを指定してください。
