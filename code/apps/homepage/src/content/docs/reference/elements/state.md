---
title: State
description: 入力や操作で変わる値を実行中に保持し、画面に反映する方法。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## 概要

Stateは、ボタンを押した回数や検索欄に入力した文字など、操作に応じて変わる値を実行中に覚えておくために使います。Counterでは、ボタンのActionが `count` を増やし、Textの式がその値を読んで表示を更新します。

値を作ってボタンで更新する操作は[StateとAction](/guides/state-and-actions/)にあります。次の起動時にも値を使いたい場合は、[Storageの使い方](/guides/resources-storage/#storageを使う)を参照してください。

## 配置場所と操作

### States

`States` は、個々のStateの定義をまとめるコンテナです。開発ツリーの `App / Store / States` または `Component / Local store / States` を右クリックして `Add state` を選びます。名前・型・初期値は、作成したStateごとに設定します。既存の定義を変更するには、対象のStateを右クリックして `Modify` を選びます。

![StudioのMain ComponentのLocal store。Statesの下に、開閉状態を保持するisOpenがある。](/images/values-actions-local-store.png)

App内の複数の場所で使う値はAppに置きます。同じ部品を2つ並べ、それぞれの選択状態などを個別に持たせたいときはComponentに置きます。実際に差を確認するには、[ローカルStateが別になる例](/guides/reuse-components/#5-ローカルstateが別になることを試す)を参照してください。

## 設定項目

例えば、Counterで押した回数を保持するには、Idを `count`、Value Typeを `number`、Initialを `Set Value` の固定値 `0` にします。

| 表示名 | 既定値・必須 | 制約・用途 |
| --- | --- | --- |
| Id | 必須、初期入力は空 | 1〜32文字。英小文字で始め、英字・数字のみ。TypeScript予約語は不可 |
| Value Type | `string` | 基本型や参照・名前付き型を選択する |
| Literal Union | オフ | string / numberの値を候補に限定する型設定 |
| Array Depth | `0` | 配列の深さ。エディターで0〜32に制限 |
| Nullable | オフ | Value TypeでObjectを選び、Array Depthが0のときに表示される。オンにすると `null` を許す |
| Initial | `Type default` | 型の既定値、固定値、式のいずれかで初期値を指定 |

![StudioのCreate State画面。countのValue Typeにnumber、InitialにSet Valueと固定値0を指定している](/images/first-project-create-state.png)

Idの例は `count`、`selectedItem`、`value2`。`Count`、`item_count`、`$count`、`class` は使えません。同じStates内の名前と、追加先から見える祖先App・ComponentのState名は重複チェックの対象になります。

Value Typeを変更するとInitialがリセットされます。型を先に選んでから初期値を設定してください。型によって固定値の入力可否が変わり、配列や構造化された値は式で指定します。Initialの式は最大4,000文字です。

Object Typeを参照する例では、`Value Type` の `Object` を選び、`Object Types` で `UserProfile` を指定します。`Initial` に設定する式と、表示までの手順は[Object TypeをStateの型に使う](/guides/object-type-state/)で確認できます。

![StudioのCreate State画面。profileのObject TypesにUserProfileを選び、Initialにnameを含む式を指定している](/images/object-type-profile-state.png)

### Type default

`Initial` に `Type default` を選ぶと、起動時に型に応じた値を使います。例えば `number` は `0`、配列は `[]`、名前付きのLiteral Unionは先頭の候補です。[型の既定値の一覧](/reference/types/#type-default)

## 参照とスコープ

表示や処理からは `$state.<Id>` として読みます。ComponentのローカルStateに加え、呼出側から引き継ぐStateも参照できる場合があります。引き継いだStateへ代入すると、親側の値が更新されます。

Initialの式に渡される主な値は `$state`、`$launch`、`$const` です。ComponentのPropsはState初期化のコンテキストに渡されません。Propsを初期値式からそのまま使えると想定しないでください。

描画・Retention評価中のStateは読み取り用です。値の代入、配列変更、深いオブジェクト変更などは更新禁止の診断対象になります。イベントActionでは更新可能なコンテキストになります。

## 実行時の動作

同じStates内の値は、まずすべて型の既定値で用意され、その後、ツリーの並び順にInitialを評価します。先に初期化されたStateは設定済みの値、後のStateはまだ型の既定値として見えます。初期値が他のStateに依存するときは順序を確認してください。

Initialの式で評価エラーが起きた場合、現行RuntimeはそのStateを型の既定値へ戻します。開発モードでは警告も出ます。式が成功した値をそのまま採用するため、設定した型に合う値を返すようにしてください。

<span id="最小例"></span>

## 更新と再描画

### Actionで値を更新する

実行中の値を変更するには、ボタンの `click` や入力欄の `input` など、イベントのActionで `$state.<Id>` に代入します。Counterでは、ボタンのTagの `Attribute` タブで `Add Event` を選び、イベント名を `click` にします。`TypeScript Action` に次のコードを設定します。

```ts
$state.count += 1;
```

![StudioのTagのAttributeタブ。clickイベントのTypeScript Actionに$state.count += 1;を設定している。](/images/first-project-click-action.png)

### Stateを参照する表示が更新される

Textを式モードにし、`String($state.count)` を設定します。ボタンを押すと、Actionの代入で `count` が変わり、その値を読むTextの式が再評価されます。最初のクリックでは表示が「0」から「1」に変わります。Conditionalの条件やLoopの配列の式でStateを読んでいる場合も、値に応じて分岐や一覧が更新されます。

実行時は、式が `$state` のどの項目を読んだかを追跡します。たとえば `$state.profile.name` を読む式は `profile` に依存します。Stateへの代入で値やオブジェクトの参照が変わると、その項目を読む式が再評価の対象になります。通常のイベントでは、処理の完了時にも画面の再評価が要求される場合があります。

### オブジェクトや配列を更新する

オブジェクトの項目だけを書き換えたり、配列に `push()` したりすると、State自体への代入が発生しません。Stateの更新として再評価を促すには、変更を反映した新しいオブジェクトや配列をStateに代入します。

```ts
$state.profile = { ...$state.profile, name: '青井みな' };
$state.items = [...$state.items, '追加した項目'];
```

### 再描画と値の寿命

表示を再評価しても、同じComponentインスタンスのローカルStateは保持されます。Componentが破棄されて作り直された場合や、Previewを閉じて新しく起動した場合は、Initialから始まります。[Counterを設定してPreviewで試す](/guides/state-and-actions/)

## 制約と注意点

- Stateの定義の型と、実行中の任意の代入に対する型検査を同一視しないでください。現在の値の代入がすべてRuntimeで型検証される仕組みではありません。
- Initialは常時再計算される式ではありません。別のStateを更新しても、初期値式が追随するわけではありません。
- Id変更後は式内の参照も確認してください。文字列のコード参照が自動で書き換わることを前提にしないでください。
- 削除時には式からの参照に対する確認が入る場合があります。削除を進める前に利用箇所を確認してください。
- Project保存はStateの定義とInitialを保存します。Previewの実行値を初期値へ書き戻す操作ではありません。

## 関連項目

- [Store](/reference/elements/store/)
- [Action](/reference/elements/action/)
- [App](/reference/elements/app/)
- [Component](/reference/elements/component/)
- [Text](/reference/elements/text/)
- [StateとAction](/guides/state-and-actions/)
- [型システム](/reference/types/)
- [ResourceとStorage](/guides/resources-storage/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="states" />
<ElementReferenceEvidence kind="state" />
