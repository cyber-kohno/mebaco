import { getCurrentWebview } from '@tauri-apps/api/webview'
import RuntimeLog from './runtime-log'

export const listenForBrowserDiagnostics = (record: RuntimeLog.Session['recordDiagnostic']) => (
  getCurrentWebview().listen<{ level: 'warning' | 'error'; text: string }>(
    'mebaco://development/browser-diagnostic',
    ({ payload }) => record(payload.level === 'warning' ? 'warn' : 'error', [payload.text]),
  )
)

const consoleLevels = {
  debug: 'debug',
  log: 'info',
  info: 'info',
  warn: 'warn',
  error: 'error',
} as const

export const captureDevelopmentConsole = (
  target: Window & Pick<typeof globalThis, 'console'>,
  record: RuntimeLog.Session['recordDiagnostic'],
): (() => void) => {
  const onError = (event: ErrorEvent) => {
    record('error', [event.error ?? event.message])
  }
  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    record('error', ['Uncaught (in promise)', event.reason])
  }
  target.addEventListener('error', onError)
  target.addEventListener('unhandledrejection', onUnhandledRejection)

  const restoreConsole = (Object.keys(consoleLevels) as (keyof typeof consoleLevels)[]).map((method) => {
    const original = target.console[method]
    const capture = (...values: unknown[]) => {
      original.apply(target.console, values)
      if (!RuntimeLog.isWritingToConsole()) record(consoleLevels[method], values)
    }
    target.console[method] = capture
    return () => {
      if (target.console[method] === capture) target.console[method] = original
    }
  })

  return () => {
    target.removeEventListener('error', onError)
    target.removeEventListener('unhandledrejection', onUnhandledRejection)
    restoreConsole.forEach((restore) => restore())
  }
}
