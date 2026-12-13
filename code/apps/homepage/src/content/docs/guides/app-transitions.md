---
title: App間の遷移
description: HomeでSettingsを遷移先に登録し、ボタンのclick ActionからSettingsを開きます。
---

同じProjectにHomeとSettingsを作り、Homeの「設定を開く」ボタンからSettingsへ移動します。Homeの `Transitions` にSettingsを登録し、ボタンのActionから `$transition.settings()` を呼び出します。

## 1. HomeとSettingsの画面を作る

1. 新規Projectの `Apps` で `Add app` を2回使い、Id `home` と `settings` のAppを作ります。どちらもMain Componentの自動生成では「はい」を選びます。各AppのEntryには、そのAppの `Main` が設定されます。
2. それぞれの `Main / Elements` に `div` のTagを作ります。各 `div` の子に、次のTagと固定値のTextを追加します。

   | App | 見出し | 見出しの下の要素 |
   | --- | --- | --- |
   | `home` | `h1` のTextに `ホーム` | `button` のTextに `設定を開く` |
   | `settings` | `h1` のTextに `設定` | `p` のTextに `ここはSettings Appの画面です。` |

3. [Styleを適用する](/guides/style-app/)の手順で `transition-screen` を作り、`font-size` を `16px`、`padding` を `20px` に設定します。両Appの `div` にそのStyleを適用します。

## 2. HomeのTransitionsにSettingsを登録する

`home / Import / Transitions` を右クリックし、`Modify` を選びます。`Update Transitions` の `Apps` で `Add` を押し、追加された行で `settings` を選んで「更新（Update）」を押します。この登録で、HomeのActionから `$transition.settings()` を呼び出せるようになります。

![StudioのUpdate Transitions画面。Homeの遷移先としてApps一覧にsettingsを登録している](/images/app-transition-imports.png)

## 3. ボタンのclick Actionで遷移を実行する

Homeの「設定を開く」ボタンの `Tag <button>` を右クリックし、`Modify` の `Attribute` タブを開きます。`Add Event` を押し、イベント名を `click` にします。`TypeScript Action` に次のコードを入力して「更新（Update）」を押します。

```ts
$transition.settings()
```

![StudioのUpdate Tag画面。AttributeタブでclickイベントのTypeScript Actionに$transition.settings()を設定している](/images/app-transition-click-action.png)

`settings` は遷移先のApp Idです。この例のSettingsには起動引数がないため、`settings()` は引数なしで呼び出せます。

## 4. PreviewでSettingsへの遷移を確認する

開発ツリーで `home` Appを選び、`T → run → Enter` でPreviewを開きます。「ホーム」が表示されたら「設定を開く」を押します。同じPreviewがSettingsのEntryで指定された `Main` に切り替わり、「設定」の見出しと本文が表示されます。

![遷移後のStudio Preview。「設定」の見出しと「ここはSettings Appの画面です。」が表示されている](/images/app-transition-settings-preview.png)

遷移できないときは、Homeの `Transitions` に `settings` があるか、ボタンのイベント名とActionが合っているか、Settingsの `Entry` に `Main` が指定されているかを順に確認します。

関連する仕様は [Transitions](/reference/elements/transitions/) と [式・コード](/reference/expressions/) を参照してください。
