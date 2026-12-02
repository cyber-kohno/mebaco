import { describe, expect, it, vi } from 'vitest'
import type MebacoElement from '@system/model/element/element'
import type TreeNode from '@system/model/tree/tree-node'
import DebugLogElement from '@system/model/debug/debug-log'
import RuntimeLog, { logHistoryLimit } from './runtime-log'

const node = (
  id: number,
  element: MebacoElement.Element,
  children: TreeNode.Node[] = [],
): TreeNode.Node => ({ id, element, isOpen: true, children })

const createSink = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
})

describe('RuntimeLog', () => {
  it('uses the common threshold and emits the fixed log metadata', () => {
    const sink = createSink()
    const root = node(1, { kind: 'project' }, [
      node(2, DebugLogElement.create()),
    ])
    const session = RuntimeLog.create(root, {
      sink,
      now: () => new Date(2026, 8, 4, 7, 8, 9, 12),
    })
    const log = session.forNode(42)
    const detail = { value: 3 }

    log.debug('hidden')
    log.info('loaded', detail)
    log.warn('careful')

    expect(sink.debug).not.toHaveBeenCalled()
    expect(sink.info).toHaveBeenCalledWith([
      '2026-09-04 07:08:09.012 [INFO] <node-42>',
      'loaded',
      detail,
    ])
    expect(sink.warn).toHaveBeenCalledWith([
      '2026-09-04 07:08:09.012 [WARN] <node-42>',
      'careful',
    ])
  })

  it('uses the nearest applicable rule, the first duplicate, and an immutable startup snapshot', () => {
    const sink = createSink()
    const onEntry = vi.fn()
    const settings: DebugLogElement.Element = {
      kind: 'debug-log', level: 'off', overrides: [
        { nodeId: 5, level: 'off', scope: 'self' },
        { nodeId: 3, level: 'warn', scope: 'subtree' },
        { nodeId: 4, level: 'debug', scope: 'subtree' },
        { nodeId: 4, level: 'off', scope: 'subtree' },
        { nodeId: 99, level: 'debug', scope: 'subtree' },
      ],
    }
    const root = node(1, { kind: 'project' }, [node(2, settings),
      node(3, { kind: 'debug' }, [
        node(4, { kind: 'debug' }, [node(5, { kind: 'debug' }, [node(6, { kind: 'debug' })])]),
        node(7, { kind: 'debug' }),
      ]),
    ])
    const session = RuntimeLog.create(root, { sink, onEntry })
    settings.level = 'debug'
    settings.overrides[2].level = 'off'
    session.forNode(4).debug('nearest rule wins')
    session.forNode(5).error('self is off')
    session.forNode(6).debug('child inherits from node 4')
    session.forNode(7).info('ancestor threshold filters info')
    session.forNode(7).warn('ancestor threshold allows warning')
    session.forNode(1).error('common threshold is off')
    session.forNode(99).error('missing node uses common')

    expect(onEntry.mock.calls.map(([level, id]) => [level, id])).toEqual([
      ['debug', 4], ['debug', 6], ['warn', 7],
    ])
    expect(session.history.snapshot().map(({ nodeId }) => nodeId)).toEqual([4, 6, 7])
  })

  it('retains only the latest entries without changing an earlier snapshot', () => {
    const session = RuntimeLog.create(node(1, { kind: 'project' }), { sink: createSink() })
    const log = session.forNode(5)
    log.info('startup')
    const beforeError = session.history.snapshot()
    for (let i = 0; i < logHistoryLimit; i++) log.info(`entry ${i}`)
    const history = session.history.snapshot()

    expect(history).toHaveLength(logHistoryLimit)
    expect(history[0].message).toBe('entry 0')
    expect(beforeError.map(({ message }) => message)).toEqual(['startup'])
  })

  it('provides a no-output session for non-preview runtimes', () => {
    expect(() => {
      RuntimeLog.noOutputSession.forNode(5).error('not emitted')
    }).not.toThrow()
  })
})
