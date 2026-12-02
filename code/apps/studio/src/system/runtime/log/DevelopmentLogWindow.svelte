<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { ToastController } from '@system/ui/feedback/toast'
  import { ToastLayer } from '@system/ui/feedback/toast/layer'
  import HighlightedSearchText from '@system/workspace/search/HighlightedSearchText.svelte'
  import { logChannelName, logHistoryLimit, type LogEntry, type LogUpdate } from './development-log'

  let entries = $state.raw<LogEntry[]>([])
  let timeQuery = $state('')
  let level = $state('')
  let idQuery = $state('')
  let query = $state('')
  let follow = $state(true)
  let viewport: HTMLDivElement
  let copyToastId: number | undefined
  const time = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hour12: false,
  })
  const searchText = $derived(query.trim())
  const normalizedSearchText = $derived(searchText.toLowerCase())
  const timePrefix = $derived(timeQuery.trim())
  const exactId = $derived(idQuery.trim())
  const formatNode = (nodeId?: number) => nodeId == null || nodeId === 0 ? '-' : String(nodeId)
  const visible = $derived(entries.filter((entry) => (
    (level === '' || entry.level === level)
    && (exactId === '' || formatNode(entry.nodeId) === exactId)
    && (timePrefix === '' || time.format(entry.time).startsWith(timePrefix))
    && entry.message.toLowerCase().includes(normalizedSearchText)
  )))

  const scrollToLatest = async () => {
    await tick()
    if (follow) viewport.scrollTop = viewport.scrollHeight
  }

  onMount(() => {
    const id = location.hash.slice(1)
    if (id === '') return
    const channel = new BroadcastChannel(logChannelName(id))
    channel.onmessage = ({ data }: MessageEvent<LogUpdate>) => {
      if (data.type === 'history') entries = data.entries
      else if (data.type === 'entries') entries = [...entries, ...data.entries].slice(-logHistoryLimit)
      else return
      if (follow) void scrollToLatest()
    }
    channel.postMessage('ready')
    return () => channel.close()
  })

  const showCopyToast = (message: string, tone: 'success' | 'danger') => {
    if (copyToastId != null) ToastController.dismiss(copyToastId)
    copyToastId = ToastController.show(message, { tone })
  }

  const copyMatchingRows = async () => {
    const rows = visible
    try {
      await navigator.clipboard.writeText(rows.map((entry) => (
        [time.format(entry.time), entry.level.toUpperCase(), formatNode(entry.nodeId), entry.message].join('\t')
      )).join('\n'))
      showCopyToast(`Copied ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`, 'success')
    } catch {
      showCopyToast('Copy failed', 'danger')
    }
  }
</script>

<main>
  <div class="toolbar">
    <label><input type="checkbox" bind:checked={follow} onchange={scrollToLatest} /> Auto-scroll</label>
    <button type="button" disabled={visible.length === 0} onclick={copyMatchingRows}>Copy all matching rows</button>
    <ToastLayer inline />
  </div>
  <div class="viewport" bind:this={viewport}>
    <table aria-label="Development log">
      <colgroup>
        <col class="time-column" />
        <col class="level-column" />
        <col class="id-column" />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">
            <label class="column-filter">Time
              <input type="text" aria-label="Filter by time prefix" bind:value={timeQuery} />
            </label>
          </th>
          <th scope="col">
            <label class="column-filter">Level
              <select aria-label="Filter by level" bind:value={level}>
                <option value="" aria-label="All levels"></option>
                <option value="debug">Debug</option>
                <option value="info">Info</option>
                <option value="warn">Warn</option>
                <option value="error">Error</option>
              </select>
            </label>
          </th>
          <th scope="col">
            <label class="column-filter">Node
              <input type="text" aria-label="Filter by Node" bind:value={idQuery} />
            </label>
          </th>
          <th scope="col">
            <label class="column-filter">Message
              <input type="search" aria-label="Filter by message" bind:value={query} />
            </label>
          </th>
        </tr>
      </thead>
      <tbody>
        {#each visible as entry (entry.id)}
          <tr>
            <td>{time.format(entry.time)}</td>
            <td><span class="level {entry.level}">{entry.level.toUpperCase()}</span></td>
            <td class="node-id">{formatNode(entry.nodeId)}</td>
            <td class="message" data-level={entry.level}><HighlightedSearchText text={entry.message} {searchText} exact={false} /></td>
          </tr>
        {:else}
          <tr><td class="empty" colspan="4">{entries.length === 0 ? 'No logs yet' : 'No matching logs'}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</main>

<style>
  :global(body) { margin: 0; font: 13px system-ui, sans-serif; color: #203237; background: #f7fafb; }
  main { display: flex; flex-direction: column; height: 100vh; }
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 12px; }
  .toolbar label { display: inline-flex; align-items: center; gap: 6px; }
  .column-filter { display: flex; flex-direction: column; gap: 4px; }
  .column-filter input, .column-filter select { box-sizing: border-box; min-width: 0; width: 100%; font-weight: normal; }
  input, select, button { font: inherit; }
  .column-filter input, select, button { padding: 4px 6px; border: 1px solid #b0c6cc; border-radius: 4px; background: #fff; color: inherit; }
  button:disabled { opacity: .5; }
  button:enabled:hover { cursor: pointer; background: #e5f2f6; border-color: #7fadb9; }
  .viewport { flex: 1; overflow: auto; scrollbar-gutter: stable; background: #fff; }
  table { width: 100%; table-layout: fixed; border-spacing: 0; text-align: left; }
  .time-column { width: 128px; }
  .level-column { width: 96px; }
  .id-column { width: 80px; }
  th { position: sticky; top: 0; background: #edf3f5; }
  th, td { padding: 6px 10px; border-bottom: 1px solid #dde7ea; vertical-align: top; white-space: nowrap; }
  td { font-family: ui-monospace, monospace; }
  .node-id, .message { white-space: pre-wrap; overflow-wrap: anywhere; }
  .message[data-level='warn'] { background: #fff9e8; }
  .message[data-level='error'] { background: #fff1f2; }
  .level { display: inline-block; padding: 1px 5px; border-radius: 4px; font-weight: 700; }
  .debug { color: #485460; background: #edf0f3; }
  .info { color: #145773; background: #e3f3fc; }
  .warn { color: #74420d; background: #fff1cf; }
  .error { color: #9a242f; background: #fce8eb; }
  .empty { padding: 20px; text-align: center; color: #51676c; font-family: inherit; }
</style>
