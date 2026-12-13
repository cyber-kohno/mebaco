---
title: Object TypeをStateの型に使う
description: UserProfileを定義し、StateのValue Typeで参照して、名前をTextに表示します。
---

`UserProfile` という名前の型に、文字列の `name` を定義します。その型を使うState `profile` に名前を入れ、Textから `$state.profile.name` で読み取ります。

## 1. UserProfileのObject Typeを定義する

1. 新規Projectの `Apps` を右クリックし、`Add app` でId `profile-demo` のAppを作ります。Main Componentの自動生成では「はい」を選びます。
2. `profile-demo / Declares / Types` を右クリックし、`Add object` を選びます。`Create Object Type` のIdに `UserProfile` を入力します。
3. `Properties` の `Add Property` を押し、左側にできた `property0` を選びます。右側で `Name` を `name`、`Value Type` を `string` にします。`Optional` と `Nullable` をオフにしたまま「作成（Create）」を押します。

![StudioのCreate Object Type画面。IdはUserProfileで、Propertiesのnameを必須のstringとして設定している](/images/object-type-profile-definition.png)

## 2. StateのValue TypeでUserProfileを選ぶ

1. `Main / Store / States` を右クリックし、`Add state` を選びます。`Create State` のIdに `profile` を入力します。
2. `Value Type` で `Object` を選びます。下に表示される `Object Types` の選択欄で `UserProfile` を指定し、`Array Depth` は `0`、`Nullable` はオフのままにします。
3. `Initial` を `Set Value` にすると、Objectの値を設定する式欄が表示されます。欄をクリックして次の式を入力します。式エディターを閉じ、「作成（Create）」を押します。

   ```ts
   ({ name: '青井みな' })
   ```

![StudioのCreate State画面。profileのValue TypeはObject、参照先はUserProfileで、Initialにnameを含む式を設定している](/images/object-type-profile-state.png)

`UserProfile` の定義で値の形を指定し、`Initial` の式で起動時に使う具体的な値を作ります。`UserProfile` が候補に出ない場合は、`profile-demo` の `Declares / Types` に保存されているかを確認します。複数のAppで共有する型は `Common / Declares / Types` に置けます。

## 3. Textの式で名前を表示する

1. `Main / Elements` に `p` のTagを作ります。その子にTextを追加し、`Use formula` で式モードに切り替えて次の式を入力します。式エディターを閉じ、Textの「作成（Create）」を押します。

   ```ts
   $state.profile.name
   ```

2. [Styleを適用する](/guides/style-app/)の手順で `profile-text` を作り、`font-size` と `margin` をどちらも `20px` に設定して `p` に適用します。
3. `profile-demo` Appを選び、`T → run → Enter` でPreviewを開きます。Stateの `profile` に入れた名前が「青井みな」と表示されます。

![StudioのPreview。TextにUserProfileのnameの値「青井みな」が表示されている](/images/object-type-profile-preview.png)

関連する仕様は[型システム](/reference/types/)、[Object Type](/reference/elements/object-type/)、[State](/reference/elements/state/)を参照してください。
