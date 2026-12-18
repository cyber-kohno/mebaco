---
title: 最初のProject
description: StudioのProjectとAppの関係を確認しながら、Counterの画面と動作を段階的に作ります。
---

Studioで小さなCounterを作り、途中の状態をPreviewで確かめます。開発トップ画面からProjectを開き、Appを定義した後、Tag、Style、State、イベントを順に加えます。

## Mebacoの仕組み

ProjectはAppや共通定義などをまとめる編集単位です。Appは実行の入口を持ち、Entryが最初に使うComponentを参照します。ComponentのElementsにUIを組み、Local storeに画面で使う状態を置けます。

- 概念を詳しく知るには [Projectの構造](/concepts/project-model/) と [Component](/concepts/component/) を参照してください。
- 要素の設定は [App](/reference/elements/app/)、[Entry](/reference/elements/entry/)、[Component](/reference/elements/component/) のリファレンスで確認できます。

## 今回のCounterの仕様

今回作るAppの Id は `counter`、最初のComponentは `Main` です。画面に見出し、数値、`+1` ボタンを置きます。数値はMainのState `count` に保持し、初期値を `0` にします。ボタンをクリックするたびに1増やします。

## 始める前に

[Mebaco Studioを起動](/start/launch-studio/)してください。保存と開き直しにはデスクトップ版Studioを使います。ツリーの左の `+` で子を展開し、項目を右クリックすると操作メニューが開きます。以下の `Main / Elements` はMainの下のElementsを指します。

## 1. 開発トップ画面からProjectを開く

ProjectはAppや共通定義をまとめる編集単位です。開発トップ画面から新規作成するか、保存済みのProjectを開くと、そのProjectの開発ツリーが表示されます。

![Studioの開発トップ画面。新規プロジェクトとプロジェクトを開く操作が表示されている](/images/first-stage-development-home.png)

この例では「新規プロジェクト」を押します。

### プロジェクトツリーの初期表示

新規Projectを開くと、ツリーの根にProjectが表示されます。StudioがApps、Launchers、Release、Common、Debugを初期生成します。Projectの直下にAppsがあることを確認してください。

![新規Projectの初期ツリー。Apps、Launchers、Release、Common、Debugが並ぶ](/images/first-stage-project.png)

### 関連する説明

- [Projectの構造](/concepts/project-model/) — Project、App、Entry、Componentの関係
- [Projectリファレンス](/reference/elements/project/) — 初期ツリーの各領域の役割

保存済みのProjectを使う場合は、開発トップ画面の「プロジェクトを開く」を選びます。

## 2. Appと最初のComponentを定義する

開いたProjectのAppsにAppを追加します。Appには実行の入口であるEntryがあります。画面を定義するComponentはAppのDeclares / Componentsに置き、Entryから参照します。今回はApp作成時の自動生成を使って両者をつなぎます。

1. `Project / Apps` を右クリックし、`Add app` を選びます。

![Appsの右クリックメニューからAdd appを選ぶ](/images/first-stage-add-app-menu.png)

2. `Create App` の `Id` に `counter` を入力し、「作成」を押します。IdはAppを識別する名前です。

![Create AppでIdにcounterを入力](/images/first-stage-create-app.png)

3. 「Main Componentを自動生成しますか？」で「はい」を選びます。Mainが作成され、Entryの参照先に設定されます。

![Main Componentの自動生成を確認するダイアログ](/images/first-stage-create-main.png)

4. `counter / Declares / Components` のMainと、AppのEntryを確認します。MainはComponentの定義、Entryは起動時にその定義を使うための参照です。

![counterの開発ツリー](/images/first-stage-app-tree.png)

## 3. 空の画面をPreviewで確認する

EntryはMainを参照していますが、MainのElementsにはまだUIがありません。

1. ツリーのApp `counter` を選択します。
2. ツリーにフォーカスがある状態で `T` を押し、Command Consoleに `run` と入力して Enter を押します。
3. 開発画面上にPreviewが開き、内容が空であることを確認します。右上の `×` で閉じます。

![Studioの開発画面に空のCounter Previewを表示](/images/first-stage-empty-preview.png)

## 4. TagとTextで見出しを置く

Elementsの下のTagはHTML要素を表します。Tagの子にTextを置くと、その要素の文字を表示できます。ここでは見出しを作ります。

1. `counter / Declares / Components / Main / Elements` を右クリックし、`Add view → Tag` を選びます。

![ElementsのAdd viewメニューからTagを選ぶ](/images/first-stage-add-tag-menu.png)

2. `Create Tag` の `Tag name` に `h1` を選び、「作成」を押します。`h1` は見出しを表します。

![Create Tagでh1を選択](/images/first-stage-create-tag.png)

3. 作った `h1` を右クリックし、`Add view → Text content` を選びます。
4. Textに固定値 `Counter` を入力し、「作成」を押します。文字の位置はTagの親子関係で決まります。文字の見た目は次のStyleで設定します。

## 5. Styleを定義して見た目を整える

Styleは再利用できる見た目の定義です。今回はCommonに置き、見出しの文字サイズと色を設定してTagに適用します。

1. `Project / Common / Declares / Styles` を右クリックし、`Add style` を選びます。

![Stylesの右クリックメニューからAdd styleを選ぶ](/images/first-stage-add-style-menu.png)

2. Idを `counter-heading` にします。PropertiesでDefaultを選び、`font-size` に `32px`、`color` に `#174d40` を追加して「作成」を押します。

![Create StyleのPropertiesにfont-sizeとcolorを設定](/images/first-stage-create-style.png)

3. `h1` を右クリックして `Modify` を選びます。StyleタブのApplied stylesでAddを押し、Select styleから `counter-heading` を選びます。

![Update TagのStyleタブでStyleを適用](/images/first-stage-apply-style.png)

4. 「更新」を押します。Appを選んで `T → run → Enter` でPreviewを開くと、見出しが表示されます。数値とボタンは次の手順で追加します。Previewを閉じます。

![Studioの開発ツリーと、見出しを表示したCounter Preview](/images/first-stage-styled-preview.png)

## 6. 数値を保持するStateを作る

Stateは実行中に変わる値を保持します。今回はMainの画面で使う数値なので、MainのStoreに置きます。

1. `Main / Local store / States` を右クリックし、`Add state` を選びます。
2. Idに `count`、Value Typeに `number` を選びます。
3. Initial bindingを固定値の `value` にし、Literal valueに `0` を入力して「作成」を押します。型を先に選ぶと、その型に合う初期値を入力できます。

![Create Stateでcountをnumber、初期値0として設定](/images/first-stage-create-state.png)

## 7. Stateの値を表示する

Textは固定の文字か、実行時に評価する式を表示できます。数値の変化を表示に反映するため、ここでは式を使います。

1. `Main / Elements` を右クリックし、`Add view → Tag` で `p` を作ります。
2. `p` の `Modify → Style` から、先ほどの `counter-heading` をApplied stylesに追加して更新します。
3. `p` を右クリックし、`Add view → Text content` を選びます。
4. `Use formula` を押し、`Text formula` を開いて `String($state.count)` を入力します。Stateの数値を文字列に変換する式です。

![Text formulaにString($state.count)を入力した画面](/images/first-stage-text-formula.png)

5. 式エディターを閉じ、Create Textで「作成」を押します。

## 8. ボタンにクリック処理を付ける

TagのイベントにTypeScript Actionを設定すると、操作に応じてStateを変更できます。

1. `Main / Elements` を右クリックし、`Add view → Tag` を選びます。Tag nameを `button` にします。
2. AttributeタブでAdd Eventを押し、イベント名を `click` にします。
3. TypeScript Actionに次のコードを入力し、「作成」を押します。

```ts
$state.count += 1;
```

![buttonのclickイベントにTypeScript Actionを入力](/images/first-stage-click-action.png)

4. `button` のModifyからStyleタブを開き、`counter-heading` を適用して更新します。
5. `button` を右クリックし、`Add view → Text content` で固定値 `+1` を作成します。これがボタンのラベルになります。

## 9. Previewで動作を確かめる

1. App `counter` を選択し、`T → run → Enter` でPreviewを開きます。
2. 見出し、`0`、`+1` ボタンを確認します。
3. `+1` を3回押します。表示が `3` になれば、clickのActionがStateを更新し、Textの式が新しい値を表示できています。

![Studioの開発画面と、ボタンを3回押したCounter Preview](/images/first-stage-counter-preview.png)

## 10. 保存して開き直す

1. Previewを閉じ、Studio上部の「保存」または `Ctrl + S` を押します。
2. 初回は保存先を選び、`counter.mbc` として保存します。
3. 「閉じる」でProjectを閉じ、「プロジェクトを開く」から保存したファイルを選びます。
4. `counter` を選択して再び実行し、初期値が `0` であることを確認します。

Previewで変更した値は、この例ではProjectの初期値に保存されません。実行をまたいで値を残す方法は [ResourceとStorage](/guides/resources-storage/) を参照してください。

## うまくいかないとき

| 状況 | 確認すること |
| --- | --- |
| Mainが見つからない | App作成時に自動生成を選んだか、EntryがMainを参照しているか確認します。 |
| Previewが空 | Main / ElementsにTagがあり、その子にTextがあるか確認します。 |
| 文字が見えない | TagのStyleにfont-sizeが設定されているか確認します。 |
| 式がそのまま表示される | Textを式モードに切り替えたか確認します。 |
| ボタンで増えない | Main / Local store / Statesのcountと、buttonのclick Actionを確認します。 |
| runが見つからない | ProjectではなくAppのcounterを選び、入力欄やダイアログを閉じてから実行します。 |

詳しくは [トラブルシューティング](/troubleshooting/)、[UIを組み立てる](/guides/build-ui/)、[StateとAction](/guides/state-and-actions/) を参照してください。
