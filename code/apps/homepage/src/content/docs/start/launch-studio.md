---
title: Studioの起動
description: Windows版Studioの取得、起動、バージョンの併用とProjectの移行方法を案内します。
---

Mebaco Studioは Windows x64 の実行ファイルとして配布しています。インストーラは不要です。初回起動から、バージョンを切り替えて使う方法までを説明します。

## Studioを起動する

1. [ダウンロード](/download/)で使用するバージョンの Studio の `Win x64 (.exe)` を選びます。
2. ダウンロードした `mebaco-studio.exe` を、継続して使うフォルダーに保存します。
3. 実行ファイルを開きます。Studioの開発トップ画面から、新しいProjectを作成するか、保存済みの `.mbc` を開けます。

Windows版Studioは Microsoft Edge WebView2 Runtime を使用します。起動できない場合は、WebView2 Runtime が導入されているか確認してください。未導入の場合は [MicrosoftのWebView2配布ページ](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)から Runtime を取得できます。

Windowsが実行前に警告を表示した場合は、ダウンロード元とファイルを確認してください。出所を確認できないファイルは実行しないでください。

## バージョンごとにフォルダーを分ける

旧バージョンを使い続けたい場合や、新しいStudioを試したい場合は、実行ファイルをバージョン別のフォルダーに保存する方法がおすすめです。

```text
Mebaco/
  0.2.2/
    mebaco-studio.exe
  次のバージョン/
    mebaco-studio.exe
```

新しいバージョンは別フォルダーに置き、各フォルダーの実行ファイルから起動します。Projectも必要に応じてコピーし、使用したStudioのバージョンを名前や保管場所で区別してください。

Studioの設定やStorageなどの保存先は、実行ファイルのフォルダーを分けても自動的には分離されません。重要なProjectや保存データは切り替え前にバックアップしてください。

## Projectの保存形式と互換性

Studioは `.mbc` に製品バージョン、Schema Gen、API Gen を記録します。現在のStudioは **API Gen が一致**することを確認し、Schema Gen に応じて次のように扱います。

| Projectの状態 | 開くときの動作 |
| --- | --- |
| Schema Gen が同じ | 通常どおり開きます。 |
| Schema Gen が古い | 対応する移行処理があれば、確認後に新しい `.mbc` を別名保存します。 |
| Schema Gen が新しい | このStudioでは開けません。対応する新しいStudioを使用してください。 |
| API Gen が異なる | このStudioでは開けません。対応するAPI GenのStudioを使用してください。 |

現在の実装には Schema Gen 1 → 2、2 → 3 の移行処理があります。移行処理が用意されていない世代は移行できません。製品バージョンが変わっても、世代が一致していれば移行は要求されません。

## Projectを移行する

1. 新しいStudioで古いProjectを開きます。
2. 移行の確認画面で **移行して別名保存** を選びます。
3. 新しい `.mbc` の保存先を指定します。
4. 保存した新しい `.mbc` を開き直し、内容と動作を確認します。

移行では新しいファイルを作成し、元の `.mbc` は上書きされません。手動バックアップは移行の必須手順ではありません。移行したファイルを旧Studioで開ける保証はないため、旧バージョンでの作業を続ける場合は、元の `.mbc` と対応するStudioを残してください。

## 利用を終了する

Studioを終了した後、不要になった実行ファイルを削除できます。ProjectやStudioの保存データは別に管理されます。保存データを整理する場合は、必要なデータのバックアップと保存先の確認を行ってください。

MCPも使う場合は [MCP・AI連携](/mcp/) を参照してください。Studioの準備ができたら [最初のProject](/start/first-project/) に進めます。
