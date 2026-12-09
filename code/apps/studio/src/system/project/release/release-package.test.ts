import { afterEach, describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import type TreeNode from '@system/model/tree/tree-node'
import type Bundle from '@system/model/release/bundle'
import Asset from '@system/model/asset/asset'
import AssetContent from '../asset-content'
import { getDialogDefaultPath, rememberDialogFolder } from '../project-dialog-folders'
import ClientPackage from '@system/client/client-package'
import { ExpressionVerificationRunner } from '@system/application/validation/expression'
import { invoke } from '@tauri-apps/api/core'
import { save } from '@tauri-apps/plugin-dialog'

vi.mock('@system/model/validation/expression/source-catalog', () => ({
  ExpressionSourceCatalog: {
    isVerificationCandidate: (_root: TreeNode.Node, node: TreeNode.Node) => node.element.kind === 'action',
  },
}))
vi.mock('@system/application/validation/expression', () => ({
  ExpressionVerificationRunner: { verify: vi.fn() },
}))
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({ writeFile: vi.fn() }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

import ReleasePackage from './release-package'

const node = (
  id: number,
  element: TreeNode.Node['element'],
  children: TreeNode.Node[] = [],
): TreeNode.Node => ({ id, element, isOpen: true, children })

describe('Release Package archive', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('blocks expression errors only on active nodes and preserves inactive content in the package', async () => {
    const inactive = { ...node(10, { kind: 'action', comment: '', source: 'missing()' }), disabled: true }
    const nested = node(12, { kind: 'action', comment: '', source: 'missing()' })
    const parent = { ...node(11, { kind: 'if', condition: 'true' }, [nested]), disabled: true }
    const component = node(9, { kind: 'component', id: 'Main', componentId: 'main-component' }, [inactive, parent])
    const app = node(5, { kind: 'app', id: 'sample-app', appId: 'sample-app-id' }, [
      node(6, { kind: 'entry', componentId: 'main-component', propBindings: [] }),
      node(7, { kind: 'declares' }, [node(8, { kind: 'components' }, [component])]),
    ])
    const launcher = node(4, {
      kind: 'launcher', launcherId: 'launcher-id', id: 'sample', appId: 'sample-app-id', argumentBindings: [],
    })
    const bundle: Bundle.Element = { kind: 'bundle', bundleId: 'bundle-id', id: 'desktop', launcherIds: ['launcher-id'] }
    const root = node(1, { kind: 'project' }, [node(2, { kind: 'launchers' }, [launcher]), node(3, { kind: 'apps' }, [app])])

    const candidate = await ReleasePackage.createRevisionCandidate(root, bundle)
    expect(candidate).toMatchObject({ moduleJson: { apps: [app] } })
    expect(ExpressionVerificationRunner.verify).not.toHaveBeenCalled()

    parent.disabled = false
    vi.mocked(ExpressionVerificationRunner.verify).mockResolvedValueOnce({ status: 'error', messages: ['Missing function.'] })
    await expect(ReleasePackage.createRevisionCandidate(root, bundle))
      .resolves.toEqual({ errors: ['node-12 action: Missing function.'] })
    expect(ExpressionVerificationRunner.verify).toHaveBeenCalledExactlyOnceWith(root, nested)
  })

  it('writes a versioned manifest and runtime module without Release settings', async () => {
    const component = node(9, { kind: 'component', id: 'Main', componentId: 'main-component' })
    const app = node(5, { kind: 'app', id: 'sample-app', appId: 'sample-app-id' }, [
      node(6, { kind: 'entry', componentId: 'main-component', propBindings: [] }),
      node(7, { kind: 'declares' }, [node(8, { kind: 'components' }, [component])]),
    ])
    const launcher = node(4, {
      kind: 'launcher', launcherId: 'launcher-id', id: 'sample', name: 'Sample',
      appId: 'sample-app-id', argumentBindings: [],
    })
    const bundle: Bundle.Element = {
      kind: 'bundle', bundleId: 'bundle-id', id: 'desktop', launcherIds: ['launcher-id'],
    }
    const asset = Asset.create('icon', 'file')
    const bytes = Uint8Array.of(137, 80, 78, 71)
    const content = await AssetContent.create('file', 'icon.png', new Map([['icon.png', bytes]]), [], AssetContent.project())
    asset.content = content
    const unused = Asset.create('unused', 'file')
    app.children.push(node(15, { kind: 'imports' }, [node(16, { kind: 'asset-imports', assetIds: [asset.assetId] })]))
    const root = node(1, { kind: 'project' }, [
      node(2, { kind: 'launchers' }, [launcher]),
      node(3, { kind: 'apps' }, [app]),
      node(10, { kind: 'common' }, [node(11, { kind: 'resources' }), node(17, { kind: 'assets' }, [node(18, asset), node(19, unused)])]),
      node(12, { kind: 'release' }, [node(13, { kind: 'bundles' }, [node(14, bundle)])]),
    ])

    const unbuiltArchive = await ReleasePackage.createArchive(root, bundle)
    expect('errors' in unbuiltArchive ? unbuiltArchive.errors : []).toContain(
      "Bundle 'desktop' has not been built. Run 'build desktop' before releasing.",
    )

    const candidate = await ReleasePackage.createRevisionCandidate(root, bundle)
    expect(candidate).not.toHaveProperty('errors')
    if ('errors' in candidate) return
    bundle.revision = {
      generation: 1,
      contentHash: candidate.contentHash,
      builtAt: '2026-09-09T00:00:00.000Z',
    }
    const archive = await ReleasePackage.createArchive(root, bundle)
    expect(archive).not.toHaveProperty('errors')
    if ('errors' in archive) return

    const zip = await JSZip.loadAsync(archive.bytes)
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'))
    const moduleJson = JSON.parse(await zip.file('module.json')!.async('string'))

    expect(manifest).toMatchObject({
      format: 'mebaco-app', formatVersion: 1,
      bundle: {
        bundleId: 'bundle-id', id: 'desktop', generation: 1,
        contentHash: candidate.contentHash, builtAt: '2026-09-09T00:00:00.000Z',
        launcherCount: 1, appCount: 1,
      },
    })
    expect(moduleJson.bundle.launcherIds).toEqual(['launcher-id'])
    expect(moduleJson.launchers[0]).toMatchObject({ launcherId: 'launcher-id' })
    expect(moduleJson.apps[0]).toMatchObject({ element: { appId: 'sample-app-id' } })
    expect(moduleJson.common.children).toMatchObject([{ element: { kind: 'assets' }, children: [{ element: asset }] }])
    expect(moduleJson.common.children[0].children).toHaveLength(1)
    expect(await zip.file(`assets/${asset.assetId}/icon.png`)?.async('uint8array')).toEqual(bytes)
    const parsed = await ClientPackage.parse('desktop.mbcapp', archive.bytes)
    expect(parsed.manifest.bundle).not.toHaveProperty('name')
    expect(parsed.assetContents?.get(content.hash)).toEqual(bytes)
    expect(JSON.stringify(moduleJson)).not.toContain('"kind":"release"')

    vi.mocked(invoke).mockRejectedValueOnce('Invalid PNG.')
    expect(await ReleasePackage.save(root, bundle, 'exe', { iconId: 'icon' })).toEqual({
      status: 'invalid', errors: ["Icon Asset 'icon': Invalid PNG."],
    })
    expect(save).not.toHaveBeenCalled()

    const preparedIcon = Uint8Array.of(1, 2, 3)
    bundle.name = 'デスクトップ アプリ'
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) })
    rememberDialogFolder('project', 'C:\\Projects\\source.mbc')
    rememberDialogFolder('export', 'C:\\Exports\\source.mbcdcl')
    vi.mocked(invoke).mockResolvedValueOnce(preparedIcon.buffer).mockResolvedValueOnce('desktop.exe')
    vi.mocked(save).mockResolvedValueOnce('C:\\desktop.exe')
    expect(await ReleasePackage.save(root, bundle, 'exe', { iconId: 'icon', directLaunch: true })).toEqual({ status: 'saved', fileName: 'desktop.exe' })
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ defaultPath: 'C:\\Exports\\desktop.exe' }))
    expect(getDialogDefaultPath('export', 'source.mbcdcl')).toBe('C:\\source.mbcdcl')
    expect(getDialogDefaultPath('project')).toBe('C:\\Projects\\')
    expect(invoke).toHaveBeenLastCalledWith('bundle_executable_save', expect.any(Uint8Array), {
      headers: { 'bundle-id': 'bundle-id', 'bundle-output-path': 'C%3A%5Cdesktop.exe', 'bundle-icon-length': '3' },
    })
    const output = vi.mocked(invoke).mock.lastCall?.[1] as Uint8Array
    expect(output.slice(-3)).toEqual(preparedIcon)
    const directPackage = await ClientPackage.parse('application.mbcapp', output.slice(0, -3))
    expect(directPackage.manifest.startup).toBe('direct-launch')
    expect(directPackage.manifest.bundle.name).toBe('デスクトップ アプリ')
    expect(directPackage.module.bundle).toEqual(parsed.module.bundle)
    expect(directPackage.manifest.bundle.contentHash).toBe(parsed.manifest.bundle.contentHash)
    expect(parsed.manifest.startup).toBeUndefined()

    asset.content = await AssetContent.create('file', 'icon.png', new Map([['icon.png', Uint8Array.of(10)]]), [], AssetContent.project())
    const staleArchive = await ReleasePackage.createArchive(root, bundle)
    expect('errors' in staleArchive ? staleArchive.errors : []).toContain(
      "Bundle 'desktop' has changed since Revision 1 was built. Run 'build desktop' before releasing.",
    )
  })

  it.each([
    ['multiple Launchers', 'Direct launch requires exactly one Launcher in the Bundle.'],
    ['a Resource imported by a transition target', 'Direct launch requires a Launcher with no Resource dependencies.'],
  ] as const)('rejects %s before showing the save dialog', async (condition, error) => {
    vi.mocked(save).mockClear()
    const launcher: TreeNode.Node['element'] = {
      kind: 'launcher', id: 'main', launcherId: 'main-launcher', appId: 'main-app', argumentBindings: [],
    }
    const makeApp = (id: number, appId: string, imports: TreeNode.Node[]) => node(id, { kind: 'app', id: appId, appId }, [
      node(id + 1, { kind: 'entry', componentId: appId, propBindings: [] }),
      node(id + 2, { kind: 'declares' }, [node(id + 3, { kind: 'components' }, [
        node(id + 4, { kind: 'component', id: 'Main', componentId: appId }),
      ])]),
      node(id + 5, { kind: 'imports' }, imports),
    ])
    const multiple = condition === 'multiple Launchers'
    const launchers = [node(3, launcher)]
    if (multiple) launchers.push(node(4, { ...launcher, id: 'second', launcherId: 'second-launcher' }))
    const root = node(1, { kind: 'project' }, [
      node(2, { kind: 'launchers' }, launchers),
      node(5, { kind: 'apps' }, [
        makeApp(10, 'main-app', multiple ? [] : [node(16, { kind: 'transitions', appIds: ['target-app'] })]),
        makeApp(20, 'target-app', [node(26, { kind: 'resource-imports', resourceIds: ['target-resource'] })]),
      ]),
      node(30, { kind: 'common' }, [node(31, { kind: 'resources' }, [
        node(32, { kind: 'text-resource', id: 'input', resourceId: 'target-resource', access: 'read' }),
      ])]),
    ])
    const bundle: Bundle.Element = {
      kind: 'bundle', id: 'desktop', bundleId: 'bundle-id',
      launcherIds: multiple ? ['main-launcher', 'second-launcher'] : ['main-launcher'],
    }
    const candidate = await ReleasePackage.createRevisionCandidate(root, bundle)
    if ('errors' in candidate) throw new Error(candidate.errors.join('\n'))
    bundle.revision = { generation: 1, contentHash: candidate.contentHash, builtAt: '2026-09-09T00:00:00.000Z' }
    expect(await ReleasePackage.save(root, bundle, 'exe', { directLaunch: true })).toEqual({
      status: 'invalid', errors: [error],
    })
    expect(save).not.toHaveBeenCalled()
  })
})
