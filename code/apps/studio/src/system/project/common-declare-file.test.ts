import { get } from 'svelte/store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import type TreeNode from '@system/model/tree/tree-node'
import Constant from '@system/model/declaration/constant'
import Component from '@system/model/component/component'
import StorageItem from '@system/model/storage/storage-item'
import StyleFixture from '@system/model/view/style/test-support/style-fixture'
import TreeStore from '@system/workspace/tree/state'
import { ProjectTreeFactory } from '@system/project/tree-factory'
import { exportCommonDeclare, importCommonDeclare } from './common-declare-file'
import ProjectFile from './project-file'
import ProjectSession from './project-session-store'

const dialogs = vi.hoisted(() => ({ open: vi.fn(), save: vi.fn() }))
const files = vi.hoisted(() => ({ readBinaryFile: vi.fn(), writeBinaryFile: vi.fn() }))
vi.mock('../ui/native-dialog-controller', () => ({ default: dialogs }))
vi.mock('../infra/tauri/filesystem', () => ({ default: files }))
vi.mock('@system/application/validation/expression', () => ({
  ExpressionVerificationRunner: { verify: vi.fn() },
}))

const common = (root: TreeNode.Node) => root.children.find((node) => node.element.kind === 'common')!
const manager = (root: TreeNode.Node, kind: string) => common(root).children
  .find((node) => node.element.kind === 'declares')!.children.find((node) => node.element.kind === kind)!

const node = (id: number, element: TreeNode.Node['element']): TreeNode.Node => ({
  id, element, isOpen: true, children: [],
})

const constant = (id: number, name: string, source: string) => node(id, Constant.create(name, { type: 'inferred' }, source))

const projectBytes = async (rootNode: TreeNode.Node, schemaGen = ProjectFile.createManifest('mebaco').schemaGen) => {
  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify({ ...ProjectFile.createManifest('mebaco'), schemaGen }))
  zip.file('project.json', JSON.stringify({ rootNode }))
  zip.file('assets/example.txt', 'project data')
  return zip.generateAsync({ type: 'uint8array' })
}

describe('Common / Declares files', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    TreeStore.replaceRoot(ProjectTreeFactory.createRootNode())
    ProjectSession.clear()
    StyleFixture.resetNodeIds()
    dialogs.open.mockResolvedValue('source.mbc')
    dialogs.save.mockResolvedValue('library.mbcdcl')
  })

  afterEach(() => vi.unstubAllGlobals())

  it('remembers the project and export folders independently', async () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) })
    const source = ProjectTreeFactory.createRootNode()
    manager(source, 'constants').children.push(constant(25, 'accent', '"blue"'))
    dialogs.open.mockResolvedValueOnce('C:\\Projects\\source.mbc')
    files.readBinaryFile.mockResolvedValueOnce(await projectBytes(source))
    await expect(ProjectFile.openFile()).resolves.toBe(true)

    dialogs.save.mockResolvedValueOnce('C:\\Desktop\\source.mbcdcl')
    await expect(exportCommonDeclare()).resolves.toEqual({ status: 'done', count: 1 })
    expect(dialogs.save).toHaveBeenLastCalledWith(expect.objectContaining({ defaultPath: 'source.mbcdcl' }))

    dialogs.open.mockResolvedValueOnce(null)
    await expect(ProjectFile.openFile()).resolves.toBe(false)
    expect(dialogs.open).toHaveBeenLastCalledWith(expect.objectContaining({ defaultPath: 'C:\\Projects\\' }))

    dialogs.save.mockResolvedValueOnce(null)
    await expect(ProjectFile.saveAs()).resolves.toEqual({ status: 'cancelled' })
    expect(dialogs.save).toHaveBeenLastCalledWith(expect.objectContaining({ defaultPath: 'C:\\Projects\\' }))

    dialogs.save.mockResolvedValueOnce(null)
    await expect(exportCommonDeclare()).resolves.toEqual({ status: 'cancelled' })
    expect(dialogs.save).toHaveBeenLastCalledWith(expect.objectContaining({ defaultPath: 'C:\\Desktop\\source.mbcdcl' }))
  })

  it('exports only the live declarations and imports them as one undoable edit with remapped references', async () => {
    const source = ProjectTreeFactory.createRootNode()
    const base = StyleFixture.style('base', { parameters: [StyleFixture.parameter('accent', 'string', 'red')] })
    const button = StyleFixture.style('button', {
      bases: [StyleFixture.base('base', { accent: { type: 'default' } })],
      rules: [StyleFixture.formula('color', '$const.accent')],
    })
    base.id = 31
    base.children[0].id = 22
    base.children[0].children[0].id = 51
    button.id = 24
    manager(source, 'styles').children.push(base, button)
    manager(source, 'constants').children.push(constant(25, 'accent', '"blue"'))
    const nested = node(32, Component.create('Label', 'label-component'))
    const wrapper = node(33, Component.create('Card', 'card-component'))
    const elements = node(34, { kind: 'elements' })
    elements.children.push(node(35, { kind: 'component-use', componentId: 'label-component', propBindings: [] }))
    wrapper.children.push(elements)
    manager(source, 'components').children.push(nested, wrapper)
    TreeStore.replaceRoot(source)

    await expect(exportCommonDeclare()).resolves.toEqual({ status: 'done', count: 5 })
    const archive = await JSZip.loadAsync(files.writeBinaryFile.mock.calls[0][1])
    expect(Object.keys(archive.files)).toEqual(['manifest.json', 'declares.json'])

    const destination = ProjectTreeFactory.createRootNode()
    manager(destination, 'constants').children.push(constant(51, 'existing', '1'))
    TreeStore.replaceRoot(destination)
    const previous = get(TreeStore.rootNode)
    const commits = vi.fn()
    const unsubscribe = TreeStore.onTransaction(commits)
    try {
      dialogs.open.mockResolvedValue('library.mbcdcl')
      files.readBinaryFile.mockResolvedValue(files.writeBinaryFile.mock.calls[0][1])
      await expect(importCommonDeclare()).resolves.toEqual({ status: 'done', count: 5 })
      const current = get(TreeStore.rootNode)
      const [newBase, newButton] = manager(current, 'styles').children
      expect(newBase.element).toMatchObject({ id: 'base' })
      expect(newBase.id).not.toBe(base.id)
      const newParameter = newBase.children[0].children[0].element
      expect(newButton.element).toMatchObject({ bases: [{
        styleId: 'styleId' in newBase.element && newBase.element.styleId,
        arguments: [{ parameterId: 'parameterId' in newParameter && newParameter.parameterId }],
      }] })
      expect(newParameter).toMatchObject({ parameterId: expect.not.stringMatching(/^parameter:accent$/) })
      const [newLabel, newCard] = manager(current, 'components').children
      expect(newLabel.element).toMatchObject({ id: 'Label', componentId: expect.not.stringMatching(/^label-component$/) })
      expect(newCard.children[0].children[0].element).toMatchObject({
        componentId: 'componentId' in newLabel.element && newLabel.element.componentId,
      })
      expect(manager(current, 'constants').children.map((item) => item.element)).toEqual([
        constant(51, 'existing', '1').element, constant(25, 'accent', '"blue"').element,
      ])
      expect(commits).toHaveBeenCalledOnce()
      expect(commits.mock.calls[0][0]).toMatchObject({ previousRootNode: previous, options: { source: 'user' } })
      TreeStore.restoreHistorySnapshot(previous, previous.id, 'undo')
      expect(get(TreeStore.rootNode)).toEqual(previous)
    } finally {
      unsubscribe()
    }
  })

  it('imports a legacy .mbc in memory and ignores the rest of the project', async () => {
    const source = ProjectTreeFactory.createRootNode()
    const declares = common(source).children.find((item) => item.element.kind === 'declares')!
    declares.children = declares.children.filter((item) => item.element.kind !== 'constants')
    manager(source, 'styles').children.push({ ...StyleFixture.style('card'), id: 51 })
    files.readBinaryFile.mockResolvedValue(await projectBytes(source, 1))

    await expect(importCommonDeclare()).resolves.toEqual({ status: 'done', count: 1 })
    expect(manager(get(TreeStore.rootNode), 'styles').children[0].element).toMatchObject({ id: 'card' })
    expect(files.writeBinaryFile).not.toHaveBeenCalled()
  })

  it('reports all conflicting IDs and leaves all declarations untouched', async () => {
    const source = ProjectTreeFactory.createRootNode()
    const destination = ProjectTreeFactory.createRootNode()
    for (const root of [source, destination]) {
      manager(root, 'constants').children.push(constant(51, 'accent', '1'), constant(22, 'size', '2'))
    }
    manager(source, 'constants').children.push(constant(23, 'newValue', '3'))
    TreeStore.replaceRoot(destination)
    const previous = get(TreeStore.rootNode)
    files.readBinaryFile.mockResolvedValue(await projectBytes(source))

    await expect(importCommonDeclare()).rejects.toThrow(/conflicts[\s\S]+constant accent[\s\S]+constant size/)
    expect(get(TreeStore.rootNode)).toBe(previous)
    expect(get(TreeStore.revision)).toBe(0)
  })

  it('rejects project dependencies and unresolved references before import or export', async () => {
    const source = ProjectTreeFactory.createRootNode()
    manager(source, 'constants').children.push(
      constant(51, 'theme', '$storage.keyValue.settings'),
      constant(22, 'styleName', '$const.missing'),
    )
    files.readBinaryFile.mockResolvedValue(await projectBytes(source))
    const previous = get(TreeStore.rootNode)

    await expect(importCommonDeclare()).rejects.toThrow(/\$storage\.keyValue\.settings[\s\S]+\$const\.missing/)
    expect(get(TreeStore.rootNode)).toBe(previous)
    TreeStore.replaceRoot(source)
    await expect(exportCommonDeclare()).rejects.toThrow(/\$storage\.keyValue\.settings/)
    expect(dialogs.save).not.toHaveBeenCalled()
  })

  it('rejects an external dependency even when it resolves in the source project', async () => {
    const source = ProjectTreeFactory.createRootNode()
    const storage = common(source).children.find((item) => item.element.kind === 'storage')!
    storage.children.push(node(22, StorageItem.create({
      id: 'settings', valueType: { type: 'string' }, nullable: false, initial: { type: 'default' },
    })))
    manager(source, 'constants').children.push(constant(51, 'theme', '$storage.keyValue.settings'))
    files.readBinaryFile.mockResolvedValue(await projectBytes(source))

    await expect(importCommonDeclare()).rejects.toThrow(/storage \/ key-value settings outside Common \/ Declares/)
  })

  it('rejects an import that would bind an existing reference to an imported declaration', async () => {
    const source = ProjectTreeFactory.createRootNode()
    manager(source, 'constants').children.push(constant(51, 'accent', '1'))
    const destination = ProjectTreeFactory.createRootNode()
    const style = StyleFixture.style('existing', { rules: [StyleFixture.formula('color', '$const.accent')] })
    manager(destination, 'styles').children.push({ ...style, id: 22 })
    TreeStore.replaceRoot(destination)
    const previous = get(TreeStore.rootNode)
    files.readBinaryFile.mockResolvedValue(await projectBytes(source))

    await expect(importCommonDeclare()).rejects.toThrow(/change existing references[\s\S]+style existing/)
    expect(get(TreeStore.rootNode)).toBe(previous)
  })

  it('leaves the newly opened project alone if it changes while reading the file', async () => {
    const source = ProjectTreeFactory.createRootNode()
    manager(source, 'constants').children.push(constant(51, 'accent', '1'))
    const archive = await projectBytes(source)
    files.readBinaryFile.mockImplementation(async () => {
      TreeStore.replaceRoot(ProjectTreeFactory.createRootNode())
      return archive
    })

    await expect(importCommonDeclare()).rejects.toThrow('The current project changed during import.')
    expect(manager(get(TreeStore.rootNode), 'constants').children).toEqual([])
  })
})
