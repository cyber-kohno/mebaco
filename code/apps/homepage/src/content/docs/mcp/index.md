---
title: MCP・AI連携
description: MCPサーバーを設定し、Studioの開発セッションを公開して、AIクライアントからProjectを読み取ります。
---

MCPを使うと、AIクライアントからMebaco Studioで開いているProjectを参照できます。ここではWindows上のCodex CLIを例に、同じPC上のStudioへ接続し、Projectの概要を読み取ります。

## 1. MCPサーバーを用意する

Studioの開始画面で `MCP Gen` を確認します。StudioとMCPサーバーは通信世代が完全に一致する組み合わせを使います。たとえば、Mebaco `0.2.2` の通信世代は `2` です。

`mebaco-mcp.exe` が手元にある場合は、その実行ファイルを使えます。ソースから用意する場合は、RustとWindows向けのビルド環境を用意し、リポジトリのルートでPowerShellから実行します。

```powershell
cargo build --release --locked --manifest-path code/apps/mcp/Cargo.toml
```

Cargoの既定の出力先は `code/apps/mcp/target/release/mebaco-mcp.exe` です。以降の例では `C:\path\to\mebaco-mcp.exe` を手元の実行ファイルの絶対パスに置き換えてください。

```powershell
& 'C:\path\to\mebaco-mcp.exe' --version
```

`bridge generation` の値がStudioの `MCP Gen` と一致していることを確認します。

## 2. AIクライアントに登録する

PowerShellでMCPサーバーを `mebaco` という名前で登録します。

```powershell
codex mcp add mebaco -- 'C:\path\to\mebaco-mcp.exe'
codex mcp list
```

一覧に `mebaco` が表示されたら、新しいCodexセッションを開始します。ほかのローカルMCPクライアントを使う場合は、接続方式に **stdio**、起動コマンドに `mebaco-mcp.exe` の絶対パスを設定し、引数は空にします。AIクライアントがサーバープロセスを起動します。 [CodexのMCP設定](https://learn.chatgpt.com/docs/extend/mcp?surface=cli#configure-with-the-cli)

## 3. Studioで開発セッションを公開する

1. Studioで接続したいProjectを開きます。
2. Projectのツリーを操作している状態で、入力欄からフォーカスを外し、`T` キーでCommand Consoleを開きます。
3. Command Consoleで `mcp start` を実行します。Studioのヘッダーに **MCP 公開中** が表示されます。
4. `mcp status` で現在の状態と `Session ID` を確認できます。複数のProjectを開いている場合は、次の手順でこのIDを照合します。

![開発セッション公開後のStudio。画面上部に「MCP 公開中」と通信世代が表示されている](/images/mcp-session-published.png)

公開したセッションは同じPC上から利用できます。MCPからの読み取りにはStudio内の未保存の変更も反映されます。

## 4. AIクライアントから初回接続を確認する

Codexのチャットに次のように入力します。複数のセッションが表示される場合は、手順3で確認した `Session ID` も指定してください。

> Mebacoの `ping` を実行してください。続けて `list_development_sessions` で公開中のStudioセッションを確認してください。対象Projectを特定でき、`compatible: true` なら、完全な `sessionId` を渡して `get_project_overview` を実行し、ProjectとAppの概要を教えてください。読み取りだけで確認してください。

- **サーバーの起動確認**は `ping` が `status: "ok"` を返せば成功です。この確認はStudioを閉じていても実行できます。
- **Studioとの接続確認**は `get_project_overview` が目的のProjectの概要を返せば成功です。Studioのヘッダーにある **Gen … · ⓘ** を押して **MCP 接続診断** を開き、「互換な外部要求の受付数」が増えたことを確認します。

![MCP 接続診断の表示例。Projectの概要を1回読み取った後、互換な外部要求の受付数は1、拒否数は0](/images/mcp-connection-diagnostics.png)

## 接続できないとき

| 状況 | 確認すること |
| --- | --- |
| `mebaco` が使えない、または `ping` が失敗する | 実行ファイルの絶対パスとクライアントのstdio設定を確認し、クライアントを再起動します。 |
| `ping` は成功するが、セッション一覧が空 | Studioで対象Projectを開いたまま `mcp status` を確認します。公開を開始してから一覧を取り直します。 |
| `compatible: false` が返る | 応答の理由を確認します。世代が不明または不一致なら、Studioの `MCP Gen` とMCPの `--version` を確認します。組み合わせを揃えたら、StudioとAIクライアント側のMCPプロセスを再起動し、再公開後の一覧から選びます。 |
| 概要取得時にセッションが見つからない | `list_development_sessions` を再実行します。公開し直すと新しい `sessionId` が発行されます。 |

使い終わったら、StudioのCommand Consoleで `mcp stop` を実行すると公開を終了できます。
