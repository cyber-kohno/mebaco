<script lang="ts">
  import { onDestroy } from 'svelte'
  import Trash2 from '@lucide/svelte/icons/trash-2'
  import Upload from '@lucide/svelte/icons/upload'
  import type Asset from '@system/model/asset/asset'
  import { importAsset } from '@system/project/asset-import'

  let { type, value, onValueChange, onBusyChange }: {
    type: Asset.Type
    value: string
    onValueChange: (value: string) => void
    onBusyChange: (busy: boolean) => void
  } = $props()
  const content = $derived(value === '' ? null : JSON.parse(value) as Asset.Content | null)
  let busy = $state(false)
  let error = $state('')
  let destroyed = false
  onDestroy(() => { destroyed = true })

  const upload = async () => {
    const selectedType = type
    busy = true
    onBusyChange(true)
    error = ''
    try {
      const imported = await importAsset(selectedType)
      if (!destroyed && type === selectedType && imported != null) onValueChange(JSON.stringify(imported))
    } catch (reason) {
      if (!destroyed) error = reason instanceof Error ? reason.message : String(reason)
    } finally {
      if (!destroyed) {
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
      <button type="button" aria-label="Remove asset contents" title="Remove asset contents" onclick={() => { error = ''; onValueChange('') }}>
        <Trash2 size={15} />
      </button>
      <span>{content.name}{type === 'directory' ? ` (${content.files.length} files)` : ''}</span>
    </div>
    <div class="asset-hash"><span>SHA-256</span><code>{content.hash}</code></div>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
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
  button, .asset-name, .asset-hash {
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
  .asset-name, .asset-hash { min-width: 0; max-width: 100%; }
  .asset-name span, code { overflow-wrap: anywhere; }
  .asset-hash { flex-wrap: wrap; color: var(--mbc-color-text-muted); }
  code { color: var(--mbc-color-text); user-select: text; }
  p { margin: 0; color: var(--mbc-color-validation-error-strong); }
</style>
