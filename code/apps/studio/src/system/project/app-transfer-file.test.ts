import { get } from 'svelte/store'
import { beforeEach, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import Asset from '@system/model/asset/asset'
import Constant from '@system/model/declaration/constant'
import type TreeNode from '@system/model/tree/tree-node'
import TreeStore from '@system/workspace/tree/state'
import createTransferCatalog from '@system/terminal/catalog/transfer-catalog'
import type { CommandContext } from '@system/terminal/command-types'
import { exportApp, importApp } from './app-transfer-file'
import AssetContent from './asset-content'
import { importCommonDeclare } from './common-declare-file'
import { createExportArchive } from './export-archive'
import { ProjectTreeFactory } from './tree-factory'

const dialogs = vi.hoisted(() => ({ open: vi.fn(), save: vi.fn() }))
const files = vi.hoisted(() => ({ readBinaryFile: vi.fn(), writeBinaryFile: vi.fn() }))
vi.mock('../ui/native-dialog-controller', () => ({ default: dialogs }))
vi.mock('../infra/tauri/filesystem', () => ({ default: files }))
vi.mock('@system/application/validation/expression', () => ({
  ExpressionVerificationRunner: { verify: vi.fn() },
}))

let id: number
const node = (element: TreeNode.Node['element'], children: TreeNode.Node[] = []): TreeNode.Node => (
  { id: ++id, element, isOpen: true, children }
)
const child = (parent: TreeNode.Node, kind: string) => parent.children.find((item) => item.element.kind === kind)!
const constant = (name: string, source: string) => node(Constant.create(name, { type: 'inferred' }, source))
const common = (root: TreeNode.Node, kind: string) => child(child(root, 'common'), kind)
const constants = (root: TreeNode.Node) => child(common(root, 'declares'), 'constants')
const app = (name: string, imports: TreeNode.Node[] = [], declarations: TreeNode.Node[] = []) => node(
  { kind: 'app', id: name, appId: `${name}-uuid` },
  [
    node({ kind: 'imports' }, imports),
    node({ kind: 'declares' }, [node({ kind: 'constants' }, declarations)]),
  ],
)
const context = (rootNode: TreeNode.Node): CommandContext => ({
  rootNode, selectedNodeId: rootNode.id, appendOutput: vi.fn(), clearOutputs: vi.fn(), close: vi.fn(),
  openPreview: vi.fn(async () => false), requestChoice: vi.fn(), requestInput: vi.fn(),
})

beforeEach(() => {
  vi.resetAllMocks()
  id = 50
  AssetContent.replaceProject()
  TreeStore.replaceRoot(ProjectTreeFactory.createRootNode())
  dialogs.save.mockResolvedValue('main.mbcexp')
  dialogs.open.mockResolvedValue('main.mbcexp')
})

it('exports the selected App and transitive dependencies and imports them through the terminal in one edit', async () => {
  const source = ProjectTreeFactory.createRootNode()
  const asset = Asset.create('icon', 'file')
  const bytes = Uint8Array.of(10, 20, 30)
  asset.content = await AssetContent.create('file', 'icon.png', new Map([['icon.png', bytes]]), [], AssetContent.project())
  common(source, 'assets').children.push(node(asset))
  common(source, 'resources').children.push(node({ kind: 'text-resource', id: 'input', resourceId: 'text-id', access: 'read' }))
  common(source, 'storage').children.push(node({
    kind: 'key-value', id: 'settings', storageId: 'storage-id', valueType: { type: 'string' },
    nullable: false, initial: { type: 'default' },
  }))
  constants(source).children.push(constant('base', '1'), constant('helper', '$const.base'), constant('unused', '0'))
  child(source, 'apps').children.push(
    app('main', [
      node({ kind: 'transitions', appIds: ['details-uuid'] }),
      node({ kind: 'resource-imports', resourceIds: ['text-id'] }),
      node({ kind: 'storage-imports', storageIds: ['storage-id'] }),
      node({ kind: 'asset-imports', assetIds: [asset.assetId] }),
    ], [constant('value', '$const.helper')]),
    app('details', [node({ kind: 'transitions', appIds: ['main-uuid'] })]),
    app('unrelated', [], [constant('unresolved', '$const.missing')]),
  )
  const components = child(common(source, 'declares'), 'components')
  components.children.push(
    node({ kind: 'component', id: 'Label', componentId: 'label-id' }),
    node({ kind: 'component', id: 'Card', componentId: 'card-id' }, [
      node({ kind: 'elements' }, [
        node({ kind: 'component-use', componentId: 'label-id', propBindings: [] }),
      ]),
    ]),
  )
  const mainApp = child(source, 'apps').children[0]
  child(mainApp, 'declares').children.push(node({ kind: 'components' }, [
    node({ kind: 'component', id: 'MainPage', componentId: 'main-page-id' }, [
      node({ kind: 'elements' }, [
        node({ kind: 'component-use', componentId: 'card-id', propBindings: [] }),
      ]),
    ]),
  ]))
  mainApp.children.push(node({ kind: 'entry', componentId: 'main-page-id', propBindings: [] }))
  TreeStore.replaceRoot(source)
  const exportCatalog = createTransferCatalog('export')
  const sourceContext = context(source)
  expect(exportCatalog.complete?.(sourceContext, ['app'], '')?.map((entry) => entry.label)).toContain('main')
  await exportCatalog.execute(sourceContext, ['app', 'main'])
  expect(sourceContext.appendOutput).toHaveBeenCalledWith('success', expect.stringContaining('Exported App'))
  expect(dialogs.save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: 'main.mbcexp' }))
  const archiveBytes = files.writeBinaryFile.mock.calls[0][1]
  const zip = await JSZip.loadAsync(archiveBytes)
  const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'))
  expect(manifest).toMatchObject({ format: 'mebaco-export', kind: 'app', version: 1 })
  const payload = await zip.file('data.json')!.async('string')
  for (const excluded of ['unrelated', 'unused', 'projectId', 'debug', 'release']) {
    expect(payload).not.toContain(excluded)
  }
  expect(zip.file(`assets/${asset.assetId}/icon.png`)).not.toBeNull()

  const destination = ProjectTreeFactory.createRootNode()
  const existing = app('existing')
  child(destination, 'apps').children.push(existing)
  AssetContent.replaceProject()
  TreeStore.replaceRoot(destination)
  const previous = get(TreeStore.rootNode)
  const destinationContext = context(previous)
  files.readBinaryFile.mockResolvedValue(archiveBytes)
  await createTransferCatalog('import').execute(destinationContext, ['app'])
  expect(destinationContext.appendOutput).toHaveBeenCalledWith('success', expect.stringContaining('Imported App'))
  const current = get(TreeStore.rootNode)
  const [, main, details] = child(current, 'apps').children
  expect(main.element).toMatchObject({ id: 'main', appId: expect.not.stringMatching('main-uuid') })
  if (main.element.kind !== 'app' || details.element.kind !== 'app') throw new Error('Expected imported Apps.')
  const imports = child(main, 'imports')
  expect(child(imports, 'transitions').element).toMatchObject({ appIds: [details.element.appId] })
  expect(child(child(details, 'imports'), 'transitions').element).toMatchObject({ appIds: [main.element.appId] })
  expect(constants(current).children.map(({ element }) => element)).toMatchObject([{ id: 'base' }, { id: 'helper' }])
  const resource = common(current, 'resources').children[0].element
  const stored = common(current, 'storage').children[0].element
  const importedAsset = common(current, 'assets').children[0].element
  if (resource.kind !== 'text-resource' || stored.kind !== 'key-value' || importedAsset.kind !== 'asset') {
    throw new Error('Expected imported definitions.')
  }
  expect(resource.resourceId).not.toBe('text-id')
  expect(stored.storageId).not.toBe('storage-id')
  expect(importedAsset.assetId).not.toBe(asset.assetId)
  expect(child(imports, 'resource-imports').element).toMatchObject({ resourceIds: [resource.resourceId] })
  expect(child(imports, 'storage-imports').element).toMatchObject({ storageIds: [stored.storageId] })
  expect(child(imports, 'asset-imports').element).toMatchObject({ assetIds: [importedAsset.assetId] })
  const [label, card] = child(common(current, 'declares'), 'components').children
  expect(card.element).toMatchObject({ id: 'Card', componentId: expect.not.stringMatching('card-id') })
  const mainPage = child(child(main, 'declares'), 'components').children[0]
  expect(child(main, 'entry').element).toMatchObject({
    componentId: mainPage.element.kind === 'component' && mainPage.element.componentId,
  })
  expect(child(mainPage, 'elements').children[0].element).toMatchObject({
    componentId: card.element.kind === 'component' && card.element.componentId,
  })
  expect(child(card, 'elements').children[0].element).toMatchObject({
    componentId: label.element.kind === 'component' && label.element.componentId,
  })
  expect(get(TreeStore.revision)).toBe(1)
  TreeStore.restoreHistorySnapshot(previous, previous.id, 'undo')
  expect(get(TreeStore.rootNode)).toEqual(previous)
  TreeStore.restoreHistorySnapshot(current, current.id, 'redo')
  expect(AssetContent.getFile(AssetContent.project(), importedAsset.content!.files[0])).toEqual(bytes)
})

it('reports App and declaration conflicts without changing the destination', async () => {
  const source = ProjectTreeFactory.createRootNode()
  const destination = ProjectTreeFactory.createRootNode()
  for (const root of [source, destination]) {
    child(root, 'apps').children.push(app('main', [], [constant('value', '$const.shared')]))
    constants(root).children.push(constant('shared', '1'))
  }
  TreeStore.replaceRoot(source)
  await exportApp('main')
  files.readBinaryFile.mockResolvedValue(files.writeBinaryFile.mock.calls[0][1])
  TreeStore.replaceRoot(destination)
  const previous = get(TreeStore.rootNode)
  await expect(importApp()).rejects.toThrow(/conflicts[\s\S]+app main[\s\S]+constant shared/)
  expect(get(TreeStore.rootNode)).toBe(previous)
  expect(get(TreeStore.revision)).toBe(0)
})

it('rejects dynamically selected dependencies and missing App Imports before opening the save dialog', async () => {
  const source = ProjectTreeFactory.createRootNode()
  child(source, 'apps').children.push(app('main', [
    node({ kind: 'asset-imports', assetIds: ['missing-asset'] }),
  ], [constant('value', '$const[name]')]))
  TreeStore.replaceRoot(source)
  await expect(exportApp('main')).rejects.toThrow(/missing-asset[\s\S]+\$const/)
  expect(dialogs.save).not.toHaveBeenCalled()
})

it('keeps the project and its asset store intact when archive content is damaged', async () => {
  const source = ProjectTreeFactory.createRootNode()
  const asset = Asset.create('icon', 'file')
  const bytes = Uint8Array.of(10, 20, 30)
  asset.content = await AssetContent.create('file', 'icon.png', new Map([['icon.png', bytes]]), [], AssetContent.project())
  common(source, 'assets').children.push(node(asset))
  child(source, 'apps').children.push(app('main', [node({ kind: 'asset-imports', assetIds: [asset.assetId] })]))
  TreeStore.replaceRoot(source)
  await exportApp('main')
  const zip = await JSZip.loadAsync(files.writeBinaryFile.mock.calls[0][1])
  zip.file(`assets/${asset.assetId}/icon.png`, Uint8Array.of(30, 20, 10))
  files.readBinaryFile.mockResolvedValue(await zip.generateAsync({ type: 'uint8array' }))
  AssetContent.replaceProject()
  TreeStore.replaceRoot(ProjectTreeFactory.createRootNode())
  const previous = get(TreeStore.rootNode)
  await expect(importApp()).rejects.toThrow('does not match its saved hash')
  expect(get(TreeStore.rootNode)).toBe(previous)
  expect(AssetContent.project().size).toBe(0)
})

it('rejects the other archive kind and the retired extension', async () => {
  files.readBinaryFile.mockResolvedValue(await createExportArchive('common-declare', {}).generateAsync({ type: 'uint8array' }))
  await expect(importApp()).rejects.toThrow("Expected export kind 'app'")
  files.readBinaryFile.mockResolvedValue(await createExportArchive('app', {}).generateAsync({ type: 'uint8array' }))
  await expect(importCommonDeclare()).rejects.toThrow("Expected export kind 'common-declare'")
  dialogs.open.mockResolvedValue('legacy.mbcdcl')
  files.readBinaryFile.mockClear()
  await expect(importCommonDeclare()).rejects.toThrow('Choose a .mbcexp file.')
  expect(files.readBinaryFile).not.toHaveBeenCalled()
})
