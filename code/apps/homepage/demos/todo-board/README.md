# チーム ToDo ボード

HomepageのStudio画面撮影に使う共通のデモProjectです。`todo-board.mbc` をStudioで開いてプレビューできます。

## 内容

- タスクの追加、完了切り替え、削除、未完了・完了の絞り込み
- `TodoBoard` と `TaskRow` のComponent、行に渡すProps
- AppのState、表示用の変数、未完了件数を数える関数
- Commonの共有Styleと、入力・クリック・変更のイベント処理

初期タスクは撮影用のサンプルです。変更は実行中のStateに反映され、再起動すると初期値に戻ります。

## 更新と撮影

`build-project.ts` が生成元です。Studioのモデルを使って編集可能なProjectを組み立てます。生成時は内部IDが新しくなるため、既存のStudio編集版を残したい場合は先に別名で保存してください。

リポジトリのルートで実行します。

```powershell
node code/apps/studio/scripts/build-todo-demo.mjs
npm --prefix code/apps/studio run capture:docs -- todo-board
npm --prefix code/apps/studio run capture:docs -- studio-navigation
```

生成したProjectを実際に開き、Previewの操作を検証します。撮影画像は `public/images/` に出力します。Studioで直接編集した場合は、そのProjectを正として保管し、生成スクリプトにも変更を反映してください。ヘッドレス環境の設定は [引継ぎメモ](../../../../../docs/HOMEPAGE_HANDOFF.md) を参照してください。
