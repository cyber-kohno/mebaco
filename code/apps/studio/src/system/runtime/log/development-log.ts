import { invoke } from '@tauri-apps/api/core'
import type RuntimeLog from './runtime-log'

export { logHistoryLimit } from './runtime-log'
export const logChannelName = (id: string) => `mebaco-development-log-${id}`

export type LogEntry = RuntimeLog.Entry

export type LogUpdate = {
  type: 'history' | 'entries'
  entries: LogEntry[]
}

export default class DevelopmentLog {
  #id = crypto.randomUUID()
  #lastSent = 0
  #channel?: BroadcastChannel
  #timer?: ReturnType<typeof setTimeout>
  #opening?: Promise<void>
  #disposed = false
  #unsubscribe?: () => void

  constructor(private readonly history: RuntimeLog.Session['history']) {}

  #queueUpdate = () => {
    if (this.#timer != null) return
    this.#timer = setTimeout(() => {
      this.#timer = undefined
      const entries = this.history.snapshot(this.#lastSent)
      if (entries.length > 0) this.#send('entries', entries)
    }, 32)
  }

  #send(type: LogUpdate['type'], entries: LogEntry[]): void {
    this.#channel?.postMessage({ type, entries } satisfies LogUpdate)
    this.#lastSent = entries.at(-1)?.id ?? this.#lastSent
  }

  async show(): Promise<void> {
    if (this.#disposed) return
    if (this.#opening != null) return this.#opening
    if (this.#channel == null) {
      this.#channel = new BroadcastChannel(logChannelName(this.#id))
      this.#channel.onmessage = ({ data }) => {
        if (data === 'ready') this.#send('history', this.history.snapshot())
      }
      this.#unsubscribe = this.history.subscribe(this.#queueUpdate)
    }
    this.#opening = invoke<void>('show_development_log', { sessionId: this.#id })
      .finally(() => { this.#opening = undefined })
    return this.#opening
  }

  dispose(): void {
    this.#disposed = true
    if (this.#channel == null) return
    this.#unsubscribe?.()
    clearTimeout(this.#timer)
    this.#channel.close()
    this.#channel = undefined
    void (this.#opening ?? Promise.resolve()).catch(() => undefined)
      .then(() => invoke('close_development_log', { sessionId: this.#id }))
      .catch((error) => console.error('Could not close the development log window.', error))
  }
}
