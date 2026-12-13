---
title: Styleを適用する
description: ボタンにStyleを適用し、同じ見た目を共有しながら背景色だけを変えます。
---

「保存する」と「公開する」のボタンに、同じ文字色・余白・角丸を使い、背景色だけを変えます。まず「保存する」に共通のStyleを適用し、次に背景色をTagごとに指定できるようにします。

## 1. Styleを作る

Projectの **Common > Declares > Styles** を右クリックして **Add style** を選び、Idを `primary-button` にします。

**Properties** タブの **Default** で **Add** を押し、PropertyとValueを1行ずつ入力します。この例ではすべて固定値を使います。

```css
padding: 12px;
background-color: #2563eb;
color: white;
font-size: 16px;
border: 0;
border-radius: 8px;
```

![StudioのCreate Style画面。PropertiesのDefaultに余白、背景色、文字色、文字サイズ、枠線、角丸を設定している](/images/style-properties.png)

**Create** を押して作成します。

## 2. Tagに適用する

`button` Tagを作り、子のTextに「保存する」と入力します。Tag自体を `Modify` で開き、**Style** タブの **Styles** で **Add** を押して `primary-button` を選び、更新します。Previewを開き、青い背景と白い文字が表示されることを確認します。

![Previewでprimary-buttonを適用した「保存する」ボタン。青い背景に白い文字が表示されている](/images/style-tag-preview.png)

TagとTextを追加する操作は[UIを組み立てる](/guides/build-ui/)にあります。

## 3. 背景色をTagごとに変える

### Styleに背景色のParameterを追加する

1. `Common / Declares / Styles / primary-button` を右クリックし、`Use parameters` を選びます。
2. 作られた `Parameters` を右クリックし、`Add parameter` を選びます。`Create Style Parameter` でIdを `surface`、Value Typeを `color` にします。`Use Default Value` はオフのまま、「作成（Create）」を押します。

   ![StudioのCreate Style Parameter画面。Idはsurface、Value Typeはcolor、Use Default Valueはオフ](/images/style-color-parameter-definition.png)

3. `primary-button` を `Modify` で開きます。`Properties` タブの `Default` にある `background-color` の値を `Use formula` で式モードに切り替え、次を入力して「更新（Update）」を押します。

```ts
$param.surface
```

`background-color` には、Styleを適用したTagから受け取る `surface` の値が入ります。次に「保存する」と「公開する」の両方に、表示したい色を設定します。

### 2つのTagから色を渡す

1. 「保存する」の `button` を `Modify` で開き、`Style` タブの `primary-button` を確認します。`surface` の `Binding` を `Set Value` にし、固定値モードの `Value` 欄に `#2563eb` を入力して更新します。
2. 同じ親の下にもう1つ `button` を追加し、その子のTextに固定値 `公開する` を入れます。Styleタブで `Add` を押して `primary-button` を選び、同じ `surface` に固定値 `#15803d` を入力して確定します。

   ![Studioの「公開する」ボタンのStyleタブ。primary-buttonのsurfaceをSet Valueにし、固定値に#15803dを入力している](/images/style-color-parameter-binding.png)

3. Previewを開き、「保存する」が青、「公開する」が緑になり、白い文字、余白、角丸が両方に適用されていることを確認します。

![StudioのPreview。同じprimary-buttonを使った2つのボタンが並び、「保存する」は青、「公開する」は緑で表示されている](/images/style-color-parameter-preview.png)

## 関連リファレンス

- 定義できる場所と各タブの設定は[Style](/reference/elements/style/)を参照してください。
- 複数のStyleや適用条件の設定は[Tagへの適用](/reference/elements/style/#tagへの適用)、引数の型と既定値は[Style Parameter](/reference/elements/style/#style-parameter)にあります。
- 共通の宣言を別のStyleから引き継ぐ場合は[継承](/reference/elements/style/#継承)、操作に応じて見た目を変える場合は[状態別のProperties](/reference/elements/style/#状態別のproperties)、動きを付ける場合は[Keyframes](/reference/elements/style/#keyframes)を参照してください。
