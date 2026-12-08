import { expect, it, vi } from 'vitest'
import DirectoryResource from '@system/model/resource/directory-resource'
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

it('dispatches inline and reused handlers after the starting script returns', async () => {
  const session = ResourceRuntime.create({ id: 1, element: { kind: 'project' }, isOpen: true, children: [] }, {
    invoke: vi.fn().mockResolvedValue(undefined),
  })
  const findItem = vi.fn(async () => ({ status: 200, body: { id: 'A001' } }))
  const server = HttpServerRuntime.create(session, [])
  invoke.mockResolvedValue({ baseUrl: 'http://127.0.0.1:4310/' })

  const action = ScriptCompiler.compile('async-action', `
    return await $httpServer.start(4310, {
      routes: [
        { method: 'GET', path: '/items/:id', handler: async request => await $fn.findItem(request) },
        { method: 'GET', path: '/health', handler: ({ path }) => ({ status: 200, body: path }) },
      ],
    })
  `)
  if (!action.ok) throw new Error(action.error.message)
  await expect(action.script({ $httpServer: server, $fn: { findItem } })).resolves.toEqual({
    baseUrl: 'http://127.0.0.1:4310/',
  })
  const [command, { target, options, channel }] = invoke.mock.calls[0]!
  expect(command).toBe('http_server_start')
  expect(target).toEqual({ sessionId: session.id, port: 4310 })
  expect(options.routes).toEqual([
    { method: 'GET', path: '/items/:id', handler: '0' },
    { method: 'GET', path: '/health', handler: '1' },
  ])

  const request = { method: 'GET', path: '/items/A001', params: { id: 'A001' }, query: {}, headers: {}, body: null }
  await channel.onmessage({ handler: '0', requestId: 'pending-request', request })
  expect(findItem).toHaveBeenCalledWith(request)
  expect(invoke).toHaveBeenLastCalledWith('http_server_respond', {
    target, requestId: 'pending-request', response: { status: 200, body: { id: 'A001' } },
  })

  await channel.onmessage({ handler: '1', requestId: 'health-request', request: { ...request, path: '/health' } })
  expect(invoke).toHaveBeenLastCalledWith('http_server_respond', {
    target, requestId: 'health-request', response: { status: 200, body: '/health' },
  })

  await expect(server.start(4311, {
    // @ts-expect-error Stale scripts can still pass a string at runtime.
    routes: [{ method: 'GET', path: '/health', handler: 'health' }],
  })).rejects.toThrow('HTTP route GET /health requires a handler function.')
  expect(invoke.mock.calls.filter(([command]) => command === 'http_server_start')).toHaveLength(1)
})

it('passes the imported Directory Resource and relative path in staticSource', async () => {
  invoke.mockClear().mockResolvedValue({ baseUrl: 'http://127.0.0.1:4310/' })
  const directory = DirectoryResource.create('workspace', 'workspace-id')
  const session = ResourceRuntime.createWithPaths({
    id: 1, element: { kind: 'project' }, isOpen: true, children: [
      { id: 2, element: directory, isOpen: true, children: [] },
    ],
  }, { 'workspace-id': 'C:\\workspace' }, { invoke: vi.fn().mockResolvedValue(undefined) })
  const server = HttpServerRuntime.create(session, ['workspace-id'])

  await server.start(4310, { staticSource: { resourceId: 'workspace', path: 'dist' } })

  expect(invoke).toHaveBeenCalledWith('http_server_start', expect.objectContaining({
    options: { routes: undefined, staticSource: { resourceId: 'workspace-id', path: 'dist' } },
  }))
})
