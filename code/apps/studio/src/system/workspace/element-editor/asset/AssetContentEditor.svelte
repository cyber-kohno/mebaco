<script lang="ts">
  import { onDestroy } from 'svelte'
  import Trash2 from '@lucide/svelte/icons/trash-2'
  import Upload from '@lucide/svelte/icons/upload'
  import Asset from '@system/model/asset/asset'
  import { translate } from '@system/application/localization'
  import { importAsset } from '@system/project/asset-import'
  import type AssetContent from '@system/project/asset-content'
  import { ConfirmDialogController } from '@system/ui/feedback/confirm'

  let { type, value, onValueChange, onBusyChange }: {
    type: Asset.Type
    value: string
    onValueChange: (value: string, files: AssetContent.Store | null) => void
    onBusyChange: (busy: boolean) => void
  } = $props()
  const content = $derived(value === '' ? null : JSON.parse(value) as Asset.Content | null)
  let busy = $state(false)
  const uploads = new AbortController()
  onDestroy(() => uploads.abort())

  const upload = async () => {
    const selectedType = type
    busy = true
    onBusyChange(true)
    try {
      const imported = await importAsset(selectedType, uploads.signal)
      if (!uploads.signal.aborted && type === selectedType && imported != null) {
        onValueChange(JSON.stringify(imported.content), imported.files)
      }
    } catch (reason) {
      if (!uploads.signal.aborted) {
        await ConfirmDialogController.openNotice({
          tone: 'warning',
          title: translate('workspace.asset.upload.failed'),
          message: reason instanceof Error ? reason.message : String(reason),
        })
      }
    } finally {
      if (!uploads.signal.aborted) {
        busy = false
        onBusyChange(false)
      }
    }
  }
</script>

<div class="asset-content">
  <button type="button" disabled={busy || content != null} onclick={() => { void upload() }}>
    <Upload size={15} />{busy ? 'Importing…' : type === 'file' ? 'Upload file' : 'Upload folder'}
  </button>
  {#if content != null}
    <div class="asset-name">
      <button type="button" aria-label="Remove asset contents" title="Remove asset contents" onclick={() => onValueChange('', null)}>
        <Trash2 size={15} />
      </button>
      <span>{content.name}{type === 'directory' ? ` (${content.files.length} files)` : ''}</span>
    </div>
    <dl class="asset-metadata">
      <dt>Size</dt><dd>{Asset.formatSize(Asset.totalSize(content))}</dd>
      <dt>Hash</dt><dd><span class="hash-algorithm">SHA-256</span> <code>{content.hash}</code></dd>
    </dl>
  {/if}
</div>

<style>
  .asset-content {
    display: grid;
    justify-items: start;
    gap: 8px;
    min-width: 0;
    color: var(--mbc-color-text);
    font-size: 13px;
    line-height: 1.4;
  }
  button, .asset-name {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  button {
    flex-shrink: 0;
    padding: 5px 9px;
    border: 1px solid var(--mbc-color-border-strong);
    border-radius: 6px;
    background: var(--mbc-color-surface);
    color: inherit;
  }
  button:disabled { opacity: 0.45; }
  button:not(:disabled):hover { background: var(--mbc-color-primary-soft); }
  .asset-name, .asset-metadata { min-width: 0; max-width: 100%; }
  .asset-name span, dd { overflow-wrap: anywhere; }
  .asset-metadata {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 4px 12px;
    margin: 0;
  }
  dt, .hash-algorithm { color: var(--mbc-color-text-muted); }
  dt { font-weight: 700; }
  dd { margin: 0; }
  code { user-select: text; }
</style>
