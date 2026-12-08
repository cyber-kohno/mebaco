import { describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import type TreeNode from '@system/model/tree/tree-node'
import type Bundle from '@system/model/release/bundle'
import Asset from '@system/model/asset/asset'
import AssetContent from '../asset-content'
import ClientPackage from '@system/client/client-package'

vi.mock('@system/model/validation/expression/source-catalog', () => ({
  ExpressionSourceCatalog: { isVerificationCandidate: () => false },
}))
vi.mock('@system/application/validation/expression', () => ({
  ExpressionVerificationRunner: { verify: vi.fn() },
}))
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({ writeFile: vi.fn() }))

import ReleasePackage from './release-package'

const node = (
  id: number,
  element: TreeNode.Node['element'],
  children: TreeNode.Node[] = [],
): TreeNode.Node => ({ id, element, isOpen: true, children })

describe('Release Package archive', () => {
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
    expect(parsed.assetContents?.get(content.hash)).toEqual(bytes)
    expect(JSON.stringify(moduleJson)).not.toContain('"kind":"release"')

    asset.content = await AssetContent.create('file', 'icon.png', new Map([['icon.png', Uint8Array.of(10)]]), [], AssetContent.project())
    const staleArchive = await ReleasePackage.createArchive(root, bundle)
    expect('errors' in staleArchive ? staleArchive.errors : []).toContain(
      "Bundle 'desktop' has changed since Revision 1 was built. Run 'build desktop' before releasing.",
    )
  })
})
