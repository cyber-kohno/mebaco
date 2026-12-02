import { beforeEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import DevelopmentLog, { logChannelName, type LogUpdate } from './development-log'
import RuntimeLog from './runtime-log'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

const command = vi.mocked(invoke)

beforeEach(() => command.mockReset().mockResolvedValue(undefined))

const runtimeLog = (now?: () => Date) => RuntimeLog.create(
  { id: 1, element: { kind: 'project' }, children: [], isOpen: true },
  { now, sink: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } },
)

it('delivers startup history, then appends live entries without repeating history', async () => {
  const date = new Date(1234)
  const session = runtimeLog(() => date)
  const log = new DevelopmentLog(session.history)
  session.forNode(7).info('ready')
  await log.show()
  const { sessionId } = command.mock.calls[0][1] as { sessionId: string }
  const viewer = new BroadcastChannel(logChannelName(sessionId))
  const receive = () => new Promise<LogUpdate>((resolve) => {
    viewer.onmessage = ({ data }) => resolve(data)
  })
  try {
    const history = receive()
    viewer.postMessage('ready')
    expect(await history).toEqual({
      type: 'history', entries: [{ id: 1, level: 'info', nodeId: 7, time: 1234, message: 'ready' }],
    })
    const update = receive()
    session.forNode(9).warn('changed')
    expect(await update).toEqual({
      type: 'entries', entries: [{ id: 2, level: 'warn', nodeId: 9, time: 1234, message: 'changed' }],
    })
  } finally {
    viewer.close()
    log.dispose()
  }
})

it('closes the window if the test run ends during its creation', async () => {
  const log = new DevelopmentLog(runtimeLog().history)
  let finishOpening!: () => void
  command.mockReturnValueOnce(new Promise<void>((resolve) => { finishOpening = resolve }))
  const first = log.show()
  const second = log.show()
  log.dispose()
  expect(command).toHaveBeenCalledTimes(1)
  finishOpening()
  await Promise.all([first, second])

  const args = command.mock.calls[0][1]
  expect(command).toHaveBeenNthCalledWith(1, 'show_development_log', args)
  expect(command).toHaveBeenNthCalledWith(2, 'close_development_log', args)
  await log.show()
  expect(command).toHaveBeenCalledTimes(2)
})
