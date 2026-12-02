<script lang="ts">
  import ArrowDown from '@lucide/svelte/icons/arrow-down'
  import ArrowUp from '@lucide/svelte/icons/arrow-up'
  import Trash2 from '@lucide/svelte/icons/trash-2'
  import DebugLog from '@system/model/debug/debug-log'
  import type TreeNode from '@system/model/tree/tree-node'
  import IconButton from '@system/ui/button/IconButton.svelte'
  import ScrollAfterUpdate from '@system/ui/scroll/scroll-after-update'
  import { parseNodeId, readDrafts, type DraftOverride } from './debug-log-overrides'

  let { value, rootNode, onValueChange }: {
    value: string
    rootNode: TreeNode.Node
    onValueChange: (value: string) => void
  } = $props()

  let list = $state<HTMLElement | null>(null)
  const rows = $derived(readDrafts(value))
  const existingIds = $derived.by(() => {
    const ids = new Set<number>()
    const visit = (node: TreeNode.Node) => {
      ids.add(node.id)
      node.children.forEach(visit)
    }
    visit(rootNode)
    return ids
  })
  const issues = $derived.by(() => {
    const seen = new Set<number>()
    return rows.map((row) => {
      const id = parseNodeId(row.nodeId)
      if (id == null) return { invalid: true, message: 'Enter a positive whole number.' }
      const messages: string[] = []
      const invalid = !existingIds.has(id)
      if (invalid) messages.push('Invalid: node does not exist.')
      if (seen.has(id)) messages.push('Duplicate: the first rule takes precedence.')
      seen.add(id)
      return { invalid, message: messages.join(' ') }
    })
  })

  const emit = (next: DraftOverride[]) => onValueChange(JSON.stringify(next))
  const add = () => {
    emit([...rows, { nodeId: '', level: 'debug', scope: 'subtree' }])
    void ScrollAfterUpdate.toEnd(() => list)
  }
  const update = (index: number, patch: Partial<DraftOverride>) => {
    emit(rows.map((row, current) => current === index ? { ...row, ...patch } : row))
  }
  const move = (index: number, offset: -1 | 1) => {
    const next = [...rows]
    const target = index + offset
    if (target < 0 || target >= next.length) return
    const [row] = next.splice(index, 1)
    next.splice(target, 0, row)
    emit(next)
  }
</script>

<section class="overrides" aria-label="Local log levels">
  <div class="header">
    <span>Local log levels</span>
    <button type="button" onclick={add}>Add</button>
  </div>
  <div class="list" bind:this={list}>
    {#each rows as row, index}
      {@const issue = issues[index]}
      <div class="row">
        <div class="fields">
          <label>Node ID
            <input type="text" inputmode="numeric" value={row.nodeId} aria-invalid={issue.invalid}
              aria-describedby={issue.message ? `log-rule-issue-${index}` : undefined}
              oninput={(event) => update(index, { nodeId: event.currentTarget.value })} />
          </label>
          <label>Level
            <select value={row.level} onchange={(event) => update(index, { level: DebugLog.parseLevel(event.currentTarget.value) })}>
              {#each DebugLog.levels as level}
                <option value={level}>{level[0].toUpperCase() + level.slice(1)}</option>
              {/each}
            </select>
          </label>
          <label>Apply to
            <select value={row.scope} onchange={(event) => update(index, {
              scope: event.currentTarget.value === 'self' ? 'self' : 'subtree',
            })}>
              <option value="subtree">Node and descendants</option>
              <option value="self">This node only</option>
            </select>
          </label>
          <div class="actions">
            <IconButton label="Move rule up" disabled={index === 0} onclick={() => move(index, -1)}>
              {#snippet icon()}<ArrowUp size={15} strokeWidth={2} />{/snippet}
            </IconButton>
            <IconButton label="Move rule down" disabled={index === rows.length - 1} onclick={() => move(index, 1)}>
              {#snippet icon()}<ArrowDown size={15} strokeWidth={2} />{/snippet}
            </IconButton>
            <IconButton label="Delete rule" onclick={() => emit(rows.filter((_, current) => current !== index))}>
              {#snippet icon()}<Trash2 size={15} strokeWidth={2} />{/snippet}
            </IconButton>
          </div>
        </div>
        {#if issue.message}
          <p id={`log-rule-issue-${index}`} class="issue" class:invalid={issue.invalid} aria-live="polite">{issue.message}</p>
        {/if}
      </div>
    {:else}
      <div class="empty">No local log levels</div>
    {/each}
  </div>
</section>

<style>
  .overrides { display: grid; grid-template-rows: min-content minmax(0, 1fr); gap: 8px; min-height: 0; }
  .header, .actions { display: flex; align-items: center; gap: 6px; }
  .header { justify-content: space-between; color: #496970; font-size: 13px; font-weight: 700; }
  .header button { height: 28px; padding: 0 10px; border: 1px solid var(--mbc-color-border-strong); border-radius: 6px; background: var(--mbc-color-surface-soft); color: #236f7a; font: inherit; }
  .header button:hover { border-color: var(--mbc-color-primary); background: var(--mbc-color-primary-soft); }
  .list { display: grid; align-content: start; gap: 8px; min-height: 0; overflow: auto; }
  .row, .empty { padding: 8px; border: 1px solid var(--mbc-color-border-strong); border-radius: 6px; background: var(--mbc-color-surface-soft); font-size: 13px; }
  .fields { display: grid; grid-template-columns: minmax(70px, 1fr) minmax(66px, 0.8fr) minmax(150px, 1.6fr) auto; align-items: end; gap: 8px; }
  label { display: grid; gap: 4px; color: #496970; font-size: 12px; font-weight: 700; }
  input, select { min-width: 0; height: 32px; box-sizing: border-box; padding: 0 8px; border: 1px solid var(--mbc-color-border-strong); border-radius: 6px; background: var(--mbc-color-surface); color: var(--mbc-color-text); font: 13px system-ui, sans-serif; }
  input[aria-invalid='true'] { border-color: #ad4545; }
  .issue { margin: 6px 0 0; color: #815514; font-size: 12px; }
  .issue.invalid { color: #a23b3b; }
  .empty { color: #59747a; }
</style>
