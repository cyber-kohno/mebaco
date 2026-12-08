<script lang="ts">
  import type Asset from '@system/model/asset/asset'
  import NodeLabel from '../NodeLabel.svelte'

  let { element }: { element: Asset.Element } = $props()
</script>

<NodeLabel tone="master" kindText="Asset">
  <span class="type">{element.type === 'directory' ? 'Folder' : 'File'}</span>
  <span>{element.id}</span>
  {#if element.content != null}
    <span class="name">[{element.content.name}]</span>
  {/if}
</NodeLabel>

<style>
  .type { margin-right: 8px; color: #9fe5ef; }
  .name { margin-left: 6px; color: #f4fbfc; }
</style>
