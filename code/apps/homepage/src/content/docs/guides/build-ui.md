---
title: UIを組み立てる
description: ComponentのElementsにTagとTextを配置し、親子関係、属性、Styleを使って画面を構成します。
---

画面はComponentの `Elements` から始まるツリーで組み立てます。ここでは「作業依頼」の入力画面を例に、要素の配置とPreviewでの確認を説明します。登録処理は [StateとAction](/guides/state-and-actions/) を参照してください。

ProjectとAppを初めて作る場合は [最初のProject](/start/first-project/) でAppとEntryの関係を確認できます。既存のAppを使う場合は、Entryが参照するComponentの `Elements` を開いてください。

## UIツリーの基本

Tagは `div`、`h2`、`input` などのHTML要素を表します。TextはTagの中に表示する文字や式です。同じ親の下に並ぶ要素は兄弟になり、Tagの子に置いた要素はそのTagの内側に表示されます。

今回の画面は次の構造です。

```text
Component / Elements
└─ Tag: div（画面の枠）
   ├─ Tag: h2
   │  └─ Text: 作業依頼
   ├─ Tag: div（入力欄のまとまり）
   │  ├─ Tag: label
   │  │  └─ Text: 作業内容
   │  └─ Tag: input
   └─ Tag: button
      └─ Text: 登録
```

![作業依頼のElementsツリー。divの下に見出し、入力欄のまとまり、ボタンがある](/images/ui-guide-tree.png)

## 親子関係を作る

1. Componentの `Elements` を右クリックし、`Add view → Tag` を選びます。Create TagのTag nameを `div` にして作成します。これが画面の枠になります。
2. 作った `div` を右クリックし、同じ操作で `h2` を追加します。続いて `h2` の子にTextを追加し、`作業依頼` と入力します。
3. 外側の `div` に戻り、子としてもう一つ `div` を追加します。その内側に `label` と `input` を順に追加します。labelの子にはText `作業内容` を置きます。
4. 外側の `div` の子に `button` を追加し、その子にText `登録` を置きます。

追加先は右クリックした要素で決まります。例えばlabelとinputを同じ階層に並べるには、両方とも内側のdivに追加します。子を持てないTagでは、追加できる項目が異なります。

## Textを配置する

Tagを右クリックして `Add view → Text content` を選び、Create TextのText欄に文字を入力して作成します。ボタンのラベルはbuttonの子に置きます。

![labelの右クリックメニューでAdd viewからText contentを選ぶ](/images/ui-guide-add-text-menu.png)

実行中の値を表示するときは `Use formula` に切り替えます。例えばnumber型の `count` がスコープにある場合、`String($state.count)` は数値を文字列に変換します。Stateの宣言と更新は [StateとAction](/guides/state-and-actions/) を参照してください。

## 入力欄の属性を設定する

1. `input` を右クリックし、`Modify` を選びます。
2. `Attribute` タブの `Add Attribute` で属性を追加し、名前を `id`、固定値を `task` にします。もう一つ `placeholder` を追加し、`作業内容を入力` を指定します。
3. 更新後、labelのAttributeにも `for` を追加し、固定値を `task` にします。これでラベルと入力欄を対応づけます。
4. buttonには `type` を固定値 `button` として設定します。クリック時の処理を付ける場合はAttributeの `Add Event` を使います。

![inputのUpdate Tag画面。Attributeタブにidとplaceholderがある](/images/ui-guide-input-attributes.png)

属性名と値の対応や利用できる属性は [Tagの仕様](/reference/elements/tag/) を参照してください。

## Styleで配置と見た目を整える

TagのStyleタブからStyleを適用します。以下は画像の例で使ったStyleと主な設定です。作成と適用の操作は [Styleを適用する](/guides/style-app/) を参照してください。

| 適用先 | Style | 主な設定 |
| --- | --- | --- |
| 外側のdiv | `request-panel` | display: flex、flex-direction: column、gap: 12px、padding: 24px、width: 360px、背景色と角丸 |
| h2 | `request-title` | font-size: 24px、color: #174d40 |
| 内側のdiv | `request-field-group` | display: flex、flex-direction: column、gap: 6px |
| label | `request-text` | font-size: 16px、color: #174d40 |
| input | `request-field` | font-size: 16px、padding: 10px、枠線と角丸 |
| button | `request-button` | font-size: 16px、padding: 10px、背景色と文字色 |

Styleを追加する前でもツリーの構造は作れます。文字が見えにくい場合は、Tagに適用したStyleの `font-size` を確認してください。

## Previewで構造を確認する

Appを選び、ツリーにフォーカスがある状態で `T → run → Enter` を実行します。Previewで見出し、入力欄、ボタンの順に表示されることを確認します。入力欄にはplaceholderが表示されます。この例の登録ボタンには処理を設定していません。

![Studioの開発ツリーと作業依頼画面のPreview。見出し、入力欄、登録ボタンが表示されている](/images/ui-guide-preview.png)

## 画面の一部を再利用する

同じ入力欄や画面のまとまりを複数箇所で使う場合は、Componentとして定義し、必要な場所にComponent Useを配置できます。値や差し込み内容の渡し方は [Componentを再利用する](/guides/reuse-components/) を参照してください。

## 関連項目

- [Tag](/reference/elements/tag/)・[Text](/reference/elements/text/) — 設定項目と仕様
- [ComponentとRetention](/concepts/component/) — 表示ツリーと値のスコープ
- [StateとAction](/guides/state-and-actions/) — 入力やクリックに応じて値を変える
- [要素一覧と仕様台帳](/reference/elements/) — Viewと制御要素の一覧
