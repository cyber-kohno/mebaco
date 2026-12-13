---
title: ComponentとRetention
description: Componentの表示をTagのツリーで組み立て、Retentionでその部分が使う値を準備する考え方。
---

Componentは、画面やその一部分を組み立てる単位です。何を表示するかは、`Elements` の下にTagやTextを置いてツリーで表します。その表示に使う値や処理は、隣の `Retention` で準備できます。

例えば、注文欄の `Retention` で「数量 × 単価」を計算しておくと、注文欄の `Elements` にある小計表示と送料無料の判定で、同じ計算結果を使えます。Componentには最初から `Retention` と `Elements` があり、注文欄のような一部分にも必要に応じて同じ組を作れます。

## Componentの基本構造

Component直下の `Elements` は、表示ツリーの根です。画面直下に置くTagは `Elements` の子に、あるTagの中に表示したいものは、そのTagの子にします。例えば注文欄は、外側の `div` の中にもう一つ `div` を置き、その下に見出しの `h2`、小計の `p`、送料無料の案内を出すConditionalを並べます。

```text
Component: Main
├─ Retention（Componentの表示に使う値や処理）
└─ Elements
   └─ Tag: div（画面全体）
      └─ Tag: div（注文欄）
         ├─ Tag: h2
         │  └─ Text: ご注文内容
         ├─ Tag: p
         │  └─ Text: 小計を表示する式
         └─ Conditional（送料無料の案内）
```

StudioでTagやTextを追加する操作は、[UIを組み立てる](/guides/build-ui/#tagとtextの役割)にあります。

## Tagの表示内容とRetentionを分ける

注文欄のように、一つの表示部分で同じ計算結果を何箇所かで使う場合は、注文欄の `div` を右クリックして `Use retention` を選びます。

**操作前**は、`h2`、`p`、`Conditional` が注文欄のTagの直下にあります。

![Use retentionの前。注文欄のdivの下にh2、p、Conditionalが並ぶStudioのツリー](/images/order-summary-before-retention.png)

**操作後**は、注文欄のTagの直下に `Retention` と `Elements` が並びます。元の子要素は順序を保ったまま、注文欄のElementsの下へ移ります。この操作の直後は、Previewに同じ注文欄が表示されます。

![Use retentionの後。注文欄のdivの下にRetentionとElementsが並び、h2、p、ConditionalがそのElements内にあるStudioのツリー](/images/order-summary-after-retention.png)

元のツリーに戻す操作と、解除できる状態は、[Remove retentionの画面付き手順](/reference/elements/retention/#remove-retentionで元に戻す)を参照してください。

## 注文欄で同じ計算結果を使う

小計の表示と送料無料の判定には、どちらも「数量 × 単価」が必要です。注文欄のRetentionに変数 `subtotal` を作ると、式を一か所にまとめて、その値を注文欄の表示で使えます。

1. MainのStateに `quantity`（数量、初期値 `2`）と `unitPrice`（単価、初期値 `3000`）を数値で用意します。[Stateの設定手順](/guides/state-and-actions/#stateを定義する)
2. 注文欄の `Retention` を右クリックして `Add declare → Variable` を選びます。Idを `subtotal` にし、Initialに式 `$state.quantity * $state.unitPrice` を設定します。
3. 隣の `Elements` で、小計のTextに式 `'小計: ' + String($var.subtotal) + '円'` を設定します。ConditionalのIfには式 `$var.subtotal >= 5000` を設定し、その中に「送料無料」のTextを置きます。

この値でPreviewすると「小計: 6000円」と「送料無料」が表示されます。数量や単価が変わって表示を再評価すると、小計の表示と送料無料の判定に同じ計算結果が使われます。変数が使える範囲や評価順は、[Retentionのリファレンス](/reference/elements/retention/)にあります。

## 値と表示内容を受け渡す

作ったComponentは、別の表示ツリーにComponent Useとして配置できます。配置する場所ごとに値を変えるにはProps、差し込む表示内容を変えるにはSlotを使います。Slotの定義、表示位置、呼び出し側で用意する内容は、それぞれSlot、Slot Use、Slot Contentで設定します。手順付きの例は[Componentを再利用する](/guides/reuse-components/)を参照してください。

差し込み内容のStateは呼出側、PropsはSlotから渡された値です。PanelのローカルStateやPropsがすべて自動で見えるという仕組みではありません。現行実装ではSlotの深い配置にも制約があります。[Slot Useの仕様](/reference/elements/slot-use/)で境界を確認してください。

このページの説明は概念の入口です。初期構造、設定、Stateの寿命、Root Partialなどは[Componentの個別仕様](/reference/elements/component/)を参照してください。Stateと表示要素は[State](/reference/elements/state/)、[Tag](/reference/elements/tag/)、[Text](/reference/elements/text/)で調べられます。
