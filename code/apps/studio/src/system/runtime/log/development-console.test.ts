import { expect, it, vi } from 'vitest'
import { captureDevelopmentConsole } from './development-console'
import RuntimeLog from './runtime-log'

it('adds console diagnostics and uncaught failures to the development log without re-logging Mebaco messages', () => {
  const browserWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  const target = Object.assign(new EventTarget(), { console }) as typeof window
  const log = RuntimeLog.create({ id: 1, isOpen: true, element: { kind: 'project' }, children: [] })
  const stop = captureDevelopmentConsole(target, log.recordDiagnostic)

  try {
    target.console.warn('browser warning')
    log.forNode(46).warn('project warning')

    const unhandled = Object.assign(new Event('unhandledrejection', { cancelable: true }), {
      reason: 'invalid HTTP method',
    })
    target.dispatchEvent(unhandled)
    target.dispatchEvent(Object.assign(new Event('error'), {
      error: new Error('script failed'),
    }))

    expect(unhandled.defaultPrevented).toBe(false)
    expect(browserWarn).toHaveBeenCalledTimes(2)
    expect(log.history.snapshot()).toMatchObject([
      { level: 'warn', nodeId: undefined, message: 'browser warning' },
      { level: 'warn', nodeId: 46, message: 'project warning' },
      { level: 'error', nodeId: undefined, message: 'Uncaught (in promise) invalid HTTP method' },
      { level: 'error', nodeId: undefined, message: expect.stringContaining('Error: script failed') },
    ])
  } finally {
    stop()
    browserWarn.mockRestore()
  }
  target.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: 'after close' }))
  expect(log.history.snapshot()).toHaveLength(4)
})
