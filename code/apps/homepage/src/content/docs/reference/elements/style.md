---
title: Style
description: 見た目の共通化、Tagへの適用、Style Parameter、条件、継承、Animationの設定。
---

import ElementReferenceEvidence from '../../../../components/ElementReferenceEvidence.astro';

## Styleでできること

Styleは、色・余白・角丸などのCSSプロパティをまとめ、複数のTagで共有するための定義です。例えば「保存する」と「公開する」のボタンで文字色と余白を揃え、背景色だけを変えたい場合は、見た目の共通部分を一つのStyleに置き、背景色を[Style Parameter](#style-parameter)としてTagから渡します。

[Styleを適用する](/guides/style-app/)では、このボタンを作り、両方の見た目をPreviewで確認するまでの操作を画面付きで説明しています。

## Styles

どこにStyleを置くかで、適用先の候補に出る範囲が決まります。

| 定義場所 | 使う範囲 | 作成方法 |
| --- | --- | --- |
| Common / Declares / Styles | Project内のAppで共通 | Stylesを右クリックして `Add style` |
| App / Declares / Styles | そのApp内 | Stylesを右クリックして `Add style` |
| ComponentやTag、LoopなどのRetention | そのRetentionが見える表示範囲 | Retentionを右クリックして `Add declare → Style` |

`Styles` は共有Styleをまとめるツリー上のコンテナです。プロパティや引数は、子のStyleごとに設定します。作成したStyleは[Tagで選択](#tagへの適用)すると画面に反映されます。

次の開発ツリーでは、`Common / Declares / Styles` に2つのStyleがあります。`button-base` の下に引数の定義、`primary-button` の下にAnimationに使うKeyframesを置いています。

![開発ツリーのCommon、Declares、Stylesを展開した画面。button-baseのParametersにsurfaceがあり、primary-buttonのLocalsにfade-inがある。](/images/reference-style-tree.png)

## Styleの設定項目

| タブ | 設定・確認する内容 |
| --- | --- |
| Info | IdはStyleの参照名（1〜32文字）。Categoryは一覧を整理する任意のラベル（最大32文字） |
| Properties | 通常時と状態別のCSSプロパティ。値は固定文字列または文字列を返す式 |
| Animations | 再生するKeyframes、状態、再生時間など |
| Inheritance | Base Style、適用条件、Parameterの割当て |
| Monitor | 解決された宣言と診断 |

Categoryは一覧の表示に使われます。CSSクラス名やセレクターの設定はありません。

## Tagへの適用

Tagの `Modify` を開き、`Style / Styles` で適用するStyleを追加します。行ごとにStyleの参照先、適用条件、Parameterの値を設定できます。

![Update TagのStyleタブ。primary-buttonの下にConditionがあり、ParameterのsurfaceにSet Valueで色を指定している。](/images/style-color-parameter-binding.png)

| 項目 | 動作 |
| --- | --- |
| Style | Tagの位置から参照できるStyleを選ぶ。複数登録できる |
| Condition | オフなら常に適用する。オンなら真偽値を返す式が `true` のときに適用する |
| Binding | 公開されたParameterごとに `Set Value` で固定値または式を指定する。Parameterに既定値があれば `Default` を選べる |

例えば、選択中の行だけ色を変える場合は、共通の行Styleに加えて、強調用のStyleを `Condition` 付きで適用します。条件や引数の式は、適用先Tagのコンテキストで評価されます。複数のStyleは一覧の順に解決されるため、同じプロパティを設定している場合は並び順と状態別の指定を確認してください。

## Parameters

Styleの右クリックメニューから `Use parameters` を選ぶと、引数の定義をまとめる `Parameters` が作られます。このコンテナはStyleごとに一つで、子の `Add parameter` から型と既定値を設定します。

### Style Parameter

![Create Style Parameter画面。Idにsurface、Value Typeにcolorを設定し、Use Default Valueはオフ。](/images/style-color-parameter-definition.png)

| 項目 | 仕様 |
| --- | --- |
| Id | 同じStyle内で一意のJavaScript識別子（1〜32文字）。式からは `$param.<id>` で参照する |
| Value Type | `string`、`number`、`boolean`、`color`。colorの引数を式で設定する場合の期待型は文字列 |
| Use Default Value / Default Value | 有効にすると、型に合う固定値を既定値として登録できる |

TagでStyleを追加すると、既定値があるParameterは `Default`、既定値がないParameterは型の初期値を入れた `Set Value` で初期化されます。型の初期値は空文字列、`0`、`false`、`#000` です。例えばガイドで使う `surface` はcolor型で、Propertiesの `background-color` から `$param.surface` を参照します。Tagごとの色を設定する操作は[2つのTagから色を渡す](/guides/style-app/#2つのtagから色を渡す)にあります。

## 継承

複数のStyleで一部の宣言を共有したいときは、`Inheritance / Inherited Styles` にBase Styleを指定します。例えば、余白と角丸をもつボタン用のBase Styleに、警告ボタン用の色を追加できます。適用時はBase Styleの宣言に続いて、派生側の宣言が解決されます。

`primary-button` の例では、`button-base` の `surface` を `Delegate` に設定しています。これで `primary-button` を選んだTagから背景色を指定できます。

![Update StyleのInheritanceタブ。Base 1にbutton-baseを選び、surfaceのBindingにDelegateを指定している。](/images/reference-style-inheritance.png)

| Binding | Base StyleのParameterをどう扱うか |
| --- | --- |
| Set Value | 派生側で固定値または式を指定する |
| Default | Base Styleの定義にある既定値を使う |
| Delegate | 派生側の公開Parameterとして引き継ぎ、さらに継承するStyleや適用先Tagで値を決める |

Base Styleを追加した直後は `Delegate` が選ばれます。Tagへの適用時にはすべての公開Parameterに対応する割当てが必要です。Base Styleの適用にも `Condition` を設定でき、派生側のParameterやLocalsを式で参照できます。欠落した参照、循環継承、同じ名前の公開Parameterの競合は解決時に診断されます。

## 状態別のProperties

通常の見た目は `Properties / Default` に、操作に応じて変えるプロパティは `Add state` で追加した状態に設定します。例えば、ボタンの通常の背景色をDefaultに置き、ポインターが乗ったときの背景色だけを `hover` に置けます。

![Update StyleのPropertiesタブで:hoverを選択した画面。右にAdd stateがあり、hover時のbackground-colorに青を設定している。](/images/reference-style-hover.png)

| 状態 | 使う場面 |
| --- | --- |
| hover | ポインターが要素に乗ったとき |
| focus / focus-visible | フォーカス時。focus-visibleはブラウザーがフォーカス表示を必要と判断したとき |
| checked | チェックボックスなどが選択されているとき |
| active | ボタンなどを押している間 |
| disabled | 対応するTagがHTML属性で無効になっているとき |

## Locals

同じStyleの中で補助値やAnimationの定義を使い回す場合は、Styleのメニューで `Use locals` を選びます。`Locals` の `Add variable` で読み取り専用のVariable、`Add keyframes` でKeyframesを作れます。

Variableはツリー順に評価され、式では `$local.<id>` で前に定義した変数を参照できます。例えば `space` に数値の `12` を入れ、paddingの式に `$local.space + 'px'` と書けます。`$var` はStyleの定義位置から見えるRetentionなどのVariableを参照します。例えば、共有StyleにLoopのItemを渡す場合は、Loop内のTagで式を評価し、Style Parameterに値を渡します。

## Keyframes

Keyframesには、Animationの途中でどのプロパティをどの値に変えるかを設定します。例えば、初期フレームの0%に `opacity: 0`、100%に `opacity: 1` を設定すると、フェードインの動きを定義できます。

![Update Keyframes画面。左の一覧でfade-inの0%フレームを選択し、右のPropertiesでopacityを0に設定している。](/images/reference-style-keyframes.png)

フレームは0〜100の有限数のOffsetを一つ以上持ち、各プロパティ値を固定値または式で設定できます。`Animations` では同じStyleのLocalsにあるKeyframesを選び、例えば `Duration` を `250ms` に設定して再生します。参照中のKeyframesを削除するときは先にAnimation側の参照を外してください。

### Animationsの設定

`Default` または `Add state` で追加した状態ごとにモードを選びます。

![Update StyleのAnimationsタブ。DefaultのSettingをCustomにして、Keyframesにfade-in、Durationに250msを設定している。](/images/reference-style-animation.png)

| モード | 動作 |
| --- | --- |
| Unspecified (inherit) | 継承されたAnimationの設定を使う |
| None | 対象の状態でAnimationを無効にする |
| Custom | Keyframesと、Duration、Timing、Delay、Iterationsなどの再生設定を指定する |

## 設定が反映されないとき

Tagの `Monitor / Resolved Style` を開き、解決された宣言や式の診断を確認します。条件・引数・継承先を確認し、hoverなど状態別の指定はPreviewで実際に操作して確かめます。CSS値の検証には実行環境の対応状況も関係します。

`Monitor` で `:hover` を選ぶと、ポインターが乗ったときの値と、その値を指定したStyleを確認できます。

![Update TagのMonitorタブで:hoverを選んだ画面。background-colorの値と指定元のStyleが並んでいる。](/images/reference-style-monitor.png)

Style ParameterやLocalsのIdを変更・削除するときは、式や継承、Tag側の参照箇所も確認してください。

## 関連項目

- [Styleを適用する](/guides/style-app/)
- [Tag](/reference/elements/tag/)
- [式・コード](/reference/expressions/)

## 実装照合・バージョン

<ElementReferenceEvidence kind="styles" />
<ElementReferenceEvidence kind="style" />
<ElementReferenceEvidence kind="style-params" />
<ElementReferenceEvidence kind="style-param" />
<ElementReferenceEvidence kind="style-locals" />
<ElementReferenceEvidence kind="style-keyframes" />
