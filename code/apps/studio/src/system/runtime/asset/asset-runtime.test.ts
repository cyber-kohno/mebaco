import { expect, it, vi } from 'vitest'
import Asset from '@system/model/asset/asset'
import type TreeNode from '@system/model/tree/tree-node'
import AssetContent from '@system/project/asset-content'
import AssetRuntime from './asset-runtime'
import ScriptCompiler from '../script/script-compiler'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke }))

const node = (id: number, element: TreeNode.Node['element'], children: TreeNode.Node[] = []): TreeNode.Node => ({
  id, element, isOpen: true, children,
})

it('exposes imported file utilities and stages only imported folders for static serving', async () => {
  const store: AssetContent.Store = new Map()
  const roles = Asset.create('roles', 'file')
  const dashboard = Asset.create('dashboard', 'directory')
  const privateAsset = Asset.create('private', 'file')
  const text = '["reader"]'
  roles.content = await AssetContent.create('file', 'roles.json', new Map([['roles.json', new TextEncoder().encode(text)]]), [], store)
  dashboard.content = await AssetContent.create('directory', 'dist', new Map([['index.html', new TextEncoder().encode('hello')]]), [], store)
  const app = node(6, { kind: 'app', id: 'demo', appId: 'demo' }, [node(7, { kind: 'imports' }, [
    node(8, { kind: 'asset-imports', assetIds: [roles.assetId, dashboard.assetId] }),
  ])])
  const root = node(1, { kind: 'project' }, [node(2, { kind: 'common' }, [node(3, { kind: 'assets' }, [
    node(4, roles), node(5, dashboard), node(9, privateAsset),
  ])]), app])
  const session = new AssetRuntime.Session(root, store)
  const assets = session.getNamespace(app)

  expect(Object.keys(assets)).toEqual(['roles'])
  expect(assets.roles.url).toMatch(/^blob:/)
  expect(await assets.roles.readText()).toBe(text)
  const expression = ScriptCompiler.compile('expression', '$asset.roles.url')
  const effect = ScriptCompiler.compile('async-action', '$state.roles = JSON.parse(await $asset.roles.readText())')
  if (!expression.ok || !effect.ok) throw new Error('Asset expressions failed to compile.')
  const state = { roles: [] as string[] }
  expect(expression.script({ $asset: assets })).toBe(assets.roles.url)
  await effect.script({ $asset: assets, $state: state })
  expect(state.roles).toEqual(['reader'])
  expect(() => session.mountDirectory(app, 'roles', 'session')).toThrow('Import the Folder Asset')

  invoke.mockResolvedValue('mount')
  expect(await session.mountDirectory(app, 'dashboard', 'session')).toBe('mount')
  expect(await session.mountDirectory(app, 'dashboard', 'session')).toBe('mount')
  expect(invoke).toHaveBeenCalledOnce()
  const [command, bytes] = invoke.mock.calls[0] as [string, Uint8Array]
  const endOfMetadata = 4 + new DataView(bytes.buffer).getUint32(0, true)
  expect(command).toBe('resource_mount_asset')
  expect(JSON.parse(new TextDecoder().decode(bytes.subarray(4, endOfMetadata)))).toMatchObject({
    files: [{ path: 'index.html', size: 5 }], sessionId: 'session',
  })
  expect(new TextDecoder().decode(bytes.subarray(endOfMetadata))).toBe('hello')
  session.dispose()
})
