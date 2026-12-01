<script lang="ts" module>
  import RuntimeLog from '@system/runtime/log/runtime-log'

  const samples: readonly [level: RuntimeLog.MessageLevel, nodeId: number, elapsedMs: number, message: string][] = [
    ['info', 12, 0, 'Order dashboard started'],
    ['debug', 24, 37, 'Loaded dashboard preferences'],
    ['info', 41, 82, 'Opening the orders view'],
    ['debug', 67, 143, 'Requesting orders for the current page'],
    ['warn', 88, 690, 'Order service responded slowly'],
    ['info', 93, 742, 'Loaded 24 orders'],
    ['debug', 104, 801, 'Applied the saved status filter'],
    ['info', 119, 1234, 'Opened order #1042'],
    ['warn', 136, 1480, 'Shipping estimate is unavailable'],
    ['error', 149, 1750, 'Could not load the customer address'],
    ['debug', 151, 1792, 'Scheduled an address lookup retry'],
    ['info', 149, 2320, 'Customer address loaded after retry'],
    ['warn', 177, 2681, 'Using the default report template'],
    ['error', 193, 3126, 'Could not save the order report'],
    ['info', 198, 3315, 'Returned to the orders view'],
  ]
</script>

<script lang="ts">
  import DebugLog from '@system/model/debug/debug-log'

  let { values }: { values: Readonly<Record<string, string>> } = $props()
  const previewId = $props.id()

  const settings: RuntimeLog.Settings = $derived({
    level: DebugLog.parseLevel(values.level),
    showLevel: values.showLevel === 'true',
    showDate: values.showDate === 'true',
    showTime: values.showTime === 'true',
    showNodeId: values.showNodeId === 'true',
  })

  const preview = $derived(samples
    .filter(([level]) => RuntimeLog.isEnabled(level, settings.level))
    .map(([level, nodeId, elapsedMs, message]) => {
      const date = new Date(2026, 0, 15, 9, 30, 0, elapsedMs)
      const prefix = RuntimeLog.formatPrefix(level, nodeId, settings, date)
      return prefix === '' ? message : `${prefix} ${message}`
    })
    .join('\n'))
</script>

<div class="log-preview">
  <label for={previewId}>Preview</label>
  <textarea id={previewId} value={preview || 'Logging is off.'} readonly></textarea>
</div>

<style>
  .log-preview {
    display: grid;
    flex: 1 0 80px;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 7px;
    min-width: 0;
  }

  label {
    color: #496970;
    font-size: 13px;
    font-weight: 600;
  }

  textarea {
    min-height: 0;
    padding: 8px 10px;
    border: 1px solid var(--mbc-color-border-strong);
    border-radius: 6px;
    background: var(--mbc-color-surface-soft);
    color: #2b4850;
    font: 12px/15px Consolas, monospace;
    overflow: auto;
    overscroll-behavior: contain;
    resize: none;
  }
</style>
