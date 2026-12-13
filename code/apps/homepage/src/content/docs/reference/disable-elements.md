---
title: ツリー要素の無効化
description: 要素の定義を残したままPreviewで一時的に除外する方法と、対応する要素。
---

## 何のために使うか

ツリー要素の無効化は、要素の定義をProjectに残したまま、Previewの表示や処理から一時的に外す機能です。デバッグ中に画面の一部を隠して原因を切り分けたり、処理の一部だけを止めて動作を比べたりするときに使えます。要素を削除する操作ではありません。

## 切り替え方

開発ツリーで対象要素を右クリックし、`Disabled` を選びます。無効化中の要素では同じメニューが `Enabled` に変わり、選ぶと元に戻ります。ツリー上で対象を選択して `D` キーを押しても切り替えられます。

無効化した要素には `× Disabled` と表示され、配下の子孫もツリー上で薄く表示されます。無効化された親要素はRuntimeで評価されず、その子要素もPreviewに表示・実行されません。親を再び有効にすると、子要素を個別に無効化していない限り、親子を含めて元の動作に戻ります。

## 対応する要素

Studioの要素定義で無効化を許可している要素は次のとおりです。

| 分類 | 無効化できる要素 | 無効化したとき |
| --- | --- | --- |
| 画面表示 | [Tag](/reference/elements/tag/)、[Text](/reference/elements/text/)、[Component Use](/reference/elements/component-use/) | 対象とその子孫をPreviewに表示しません。TagのHTML属性 `disabled` とは別の機能です |
| 表示の分岐・繰り返し | 表示用[Conditional](/reference/elements/conditional/)、If・Else If・Else（Conditional内）、表示用[Switch](/reference/elements/switch/)、Case・Default（Switch内）、[Loop](/reference/elements/loop/) | 対象の分岐・繰り返しを評価対象から外します。無効な分岐は選択されず、他に有効な条件や既定分岐があればそちらが使われます |
| 処理 | [Action](/reference/elements/action/)、[Effect](/reference/elements/effect/)、[Promise](/reference/elements/promise/)、[Transition](/reference/elements/transition/) | ActionやEffectは実行されず、PromiseやTransitionは処理対象から外れます |

一覧はStudioの要素定義にある `canDisable` の設定に基づいています。Procedure用のControl ConditionalとControl Switchは無効化できないため、表のConditional・Switchは画面表示用の要素を指します。コンテナを無効化できるか、その子要素を個別に無効化できるかは要素ごとに異なります。

## 使うときの注意

- 無効化はPreview上の一時的な確認に使えますが、Projectに保存される設定です。作業後に必要な要素を有効へ戻したか確認してください。
- 無効化した要素の配下では式やActionなどが評価されないため、その配下で起きていた警告やエラーも確認できなくなります。
- `button` の操作をユーザーにさせない目的なら、Tag自体を無効化するのではなくHTML属性の `disabled` を設定します。ツリー要素の無効化ではボタン自体が表示されなくなります。

## 関連項目

- [キーボードショートカット](/reference/keyboard-shortcuts/)
- [Tag](/reference/elements/tag/)
- [Action](/reference/elements/action/)
