import { expect, it, vi } from 'vitest'
import HttpServerRuntime from './http-server-runtime'
import ResourceRuntime from '../resource/resource-runtime'
import ScriptCompiler from '../script/script-compiler'

const invoke = vi.hoisted(() => vi.fn())

vi.mock('@tauri-apps/api/core', () => ({
  invoke,
  Channel: class Channel {
    constructor(readonly onmessage: (request: unknown) => Promise<void>) {}
  },
}))

it('starts through the script namespace and sends Function results back to the owning native server', async () => {
  const session = ResourceRuntime.create({ id: 1, element: { kind: 'project' }, isOpen: true, children: [] }, {
    invoke: vi.fn().mockResolvedValue(undefined),
  })
  const findItem = vi.fn(async () => ({ status: 200, body: { id: 'A001' } }))
  const server = HttpServerRuntime.create(session, [], () => ({ findItem }))
  invoke.mockResolvedValue({ baseUrl: 'http://127.0.0.1:4310/' })

  const action = ScriptCompiler.compile('async-action', `
    return await $httpServer.start(4310, {
      routes: [{ method: 'GET', path: '/items/:id', handler: 'findItem' }],
    })
  `)
  if (!action.ok) throw new Error(action.error.message)
  await expect(action.script({ $httpServer: server })).resolves.toEqual({ baseUrl: 'http://127.0.0.1:4310/' })
  const [command, { target, channel }] = invoke.mock.calls[0]!
  expect(command).toBe('http_server_start')
  expect(target).toEqual({ sessionId: session.id, port: 4310 })

  const request = { method: 'GET', path: '/items/A001', params: { id: 'A001' }, query: {}, headers: {}, body: null }
  await channel.onmessage({ handler: 'findItem', requestId: 'pending-request', request })
  expect(findItem).toHaveBeenCalledWith(request)
  expect(invoke).toHaveBeenLastCalledWith('http_server_respond', {
    target, requestId: 'pending-request', response: { status: 200, body: { id: 'A001' } },
  })
})
