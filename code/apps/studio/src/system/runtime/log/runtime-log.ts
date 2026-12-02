import type TreeNode from '@system/model/tree/tree-node'
import DebugLogElement from '@system/model/debug/debug-log'

export const logHistoryLimit = 1000

namespace RuntimeLog {
  export type MessageLevel = Exclude<DebugLogElement.Level, 'off'>

  export type Value = Readonly<Record<MessageLevel, (...values: unknown[]) => void>>

  export type Sink = Readonly<Record<
    MessageLevel,
    (values: readonly unknown[]) => void
  >>

  export type Session = {
    readonly history: Pick<History, 'snapshot' | 'subscribe'>
    forNode: (nodeId: number) => Value
    recordDiagnostic: (level: MessageLevel, values: readonly unknown[], nodeId?: number) => void
  }

  export type Entry = Readonly<{
    id: number
    level: MessageLevel
    nodeId?: number
    time: number
    message: string
  }>

  class History {
    #entries: Entry[] = []
    #nextId = 0
    #listeners = new Set<() => void>()

    record(level: MessageLevel, nodeId: number | undefined, date: Date, values: readonly unknown[]): void {
      const message = values.map((value) => {
        try {
          if (typeof value === 'string') return value
          if (value instanceof Error) return value.stack ?? value.toString()
          return JSON.stringify(value) ?? String(value)
        }
        catch { return '[unserializable]' }
      }).join(' ').slice(0, 2000)
      this.#entries.push({ id: ++this.#nextId, level, nodeId, time: date.getTime(), message })
      if (this.#entries.length > logHistoryLimit) this.#entries.shift()
      this.#listeners.forEach((listener) => listener())
    }

    snapshot(afterId = 0): Entry[] {
      return this.#entries.filter((entry) => entry.id > afterId)
    }

    subscribe(listener: () => void): () => void {
      this.#listeners.add(listener)
      return () => { this.#listeners.delete(listener) }
    }
  }

  export type CreateOptions = {
    sink?: Sink
    now?: () => Date
    onEntry?: (level: MessageLevel, nodeId: number, date: Date, values: readonly unknown[]) => void
  }

  const noop = () => undefined
  const noopValue: Value = Object.freeze({
    debug: noop,
    info: noop,
    warn: noop,
    error: noop,
  })

  let writingToConsole = false
  export const isWritingToConsole = () => writingToConsole

  // Entries written by Mebaco already reach the development log directly.
  export const writeConsole = (level: MessageLevel, values: readonly unknown[]): void => {
    const wasWriting = writingToConsole
    writingToConsole = true
    try { console[level](...values) }
    finally { writingToConsole = wasWriting }
  }

  const consoleSink: Sink = Object.freeze({
    debug: (values) => writeConsole('debug', values),
    info: (values) => writeConsole('info', values),
    warn: (values) => writeConsole('warn', values),
    error: (values) => writeConsole('error', values),
  })

  const levelRanks: Readonly<Record<DebugLogElement.Level, number>> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
    off: 4,
  }

  const pad = (value: number, length = 2): string => String(value).padStart(length, '0')

  const formatDate = (value: Date): string => [
    value.getFullYear(),
    pad(value.getMonth() + 1),
    pad(value.getDate()),
  ].join('-')

  const formatTime = (value: Date): string => [
    pad(value.getHours()),
    pad(value.getMinutes()),
    pad(value.getSeconds()),
  ].join(':') + `.${pad(value.getMilliseconds(), 3)}`

  export const isEnabled = (level: MessageLevel, threshold: DebugLogElement.Level): boolean => (
    levelRanks[level] >= levelRanks[threshold]
  )

  const formatPrefix = (
    level: MessageLevel,
    nodeId: number | undefined,
    date: Date,
  ): string => `${formatDate(date)} ${formatTime(date)} [${level.toUpperCase()}]${nodeId == null ? '' : ` <node-${nodeId}>`}`

  export const formatLine = (
    level: MessageLevel, nodeId: number | undefined, date: Date, message: string,
  ): string => `${formatPrefix(level, nodeId, date)} ${message}`

  const resolveLevels = (root: TreeNode.Node, settings: DebugLogElement.Element) => {
    const overrides = new Map<number, DebugLogElement.Override>()
    for (const rule of settings.overrides ?? []) {
      if (!overrides.has(rule.nodeId)) overrides.set(rule.nodeId, rule)
    }

    const levels = new Map<number, DebugLogElement.Level>()
    const visit = (node: TreeNode.Node, inherited: DebugLogElement.Level) => {
      const rule = overrides.get(node.id)
      levels.set(node.id, rule?.level ?? inherited)
      const forChildren = rule?.scope === 'subtree' ? rule.level : inherited
      node.children.forEach((child) => visit(child, forChildren))
    }
    if (overrides.size > 0) visit(root, settings.level)
    return levels
  }

  const createValue = (
    nodeId: number,
    threshold: DebugLogElement.Level,
    sink: Sink,
    now: () => Date,
    history: History,
    onEntry: CreateOptions['onEntry'],
  ): Value => {
    const write = (level: MessageLevel, values: readonly unknown[]) => {
      if (!isEnabled(level, threshold)) return
      const date = now()
      history.record(level, nodeId, date, values)
      onEntry?.(level, nodeId, date, values)
      sink[level]([formatPrefix(level, nodeId, date), ...values])
    }

    return Object.freeze({
      debug: (...values: unknown[]) => write('debug', values),
      info: (...values: unknown[]) => write('info', values),
      warn: (...values: unknown[]) => write('warn', values),
      error: (...values: unknown[]) => write('error', values),
    })
  }

  export const create = (
    rootNode: TreeNode.Node,
    options: CreateOptions = {},
  ): Session => {
    const settings = DebugLogElement.findNode(rootNode)?.element ?? DebugLogElement.create()
    const defaultLevel = settings.level
    const levels = resolveLevels(rootNode, settings)
    const sink = options.sink ?? consoleSink
    const now = options.now ?? (() => new Date())
    const history = new History()
    const values = new Map<number, Value>()
    return {
      history,
      recordDiagnostic: (level, values, nodeId) => history.record(level, nodeId, now(), values),
      forNode: (nodeId) => {
        let value = values.get(nodeId)
        if (value == null) {
          value = createValue(nodeId, levels.get(nodeId) ?? defaultLevel, sink, now, history, options.onEntry)
          values.set(nodeId, value)
        }
        return value
      },
    }
  }

  export const noOutputSession: Session = Object.freeze({
    history: new History(),
    forNode: () => noopValue,
    recordDiagnostic: noop,
  })
}

export default RuntimeLog
