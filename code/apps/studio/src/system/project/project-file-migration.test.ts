import { beforeEach, describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import type TreeNode from '@system/model/tree/tree-node'
import { API_GEN, APP_VERSION, SCHEMA_GEN } from '../version'
import { migrateProjectTree } from './project-migrations'

const mocks = vi.hoisted(() => ({
  open: vi.fn(), save: vi.fn(), confirm: vi.fn(), read: vi.fn(), writeNew: vi.fn(),
  replaceRoot: vi.fn(), markSaved: vi.fn(), clearVerification: vi.fn(), showToast: vi.fn(),
}))
vi.mock('@system/workspace/tree/state', () => ({ default: { replaceRoot: mocks.replaceRoot, rootNode: { subscribe: () => () => {} } } }))
vi.mock('./project-session-store', () => ({ default: { markSaved: mocks.markSaved } }))
vi.mock('@system/workspace/validation/state', () => ({ ExpressionVerificationStore: { clear: mocks.clearVerification } }))
vi.mock('../ui/native-dialog-controller', () => ({ default: { open: mocks.open, save: mocks.save } }))
vi.mock('@system/ui/feedback/confirm', () => ({ ConfirmDialogController: { open: mocks.confirm } }))
vi.mock('../infra/tauri/filesystem', () => ({ default: { readBinaryFile: mocks.read, writeNewBinaryFile: mocks.writeNew } }))
vi.mock('@system/ui/feedback/toast', () => ({ ToastController: { show: mocks.showToast } }))

import ProjectFile from './project-file'

const sourcePath = 'C:\\Projects\\old.mbc'
const newPath = `C:\\Projects\\old-gen${SCHEMA_GEN}.mbc`
const assetContent = Uint8Array.of(0, 255, 128, 4)
const legacyLog = {
  kind: 'debug-log', level: 'warn', showLevel: false, showDate: true, showTime: false, showNodeId: false,
}
const projectNode = (log: unknown = legacyLog) => ({
  id: 1, element: { kind: 'project', projectId: 'same-project' }, isOpen: true,
  children: [{ id: 15, element: log, isOpen: true, children: [] }],
})

const makeFile = async (schemaGen: unknown, rootNode: unknown = projectNode(), apiGen = API_GEN) => {
  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify({
    format: 'mebaco', appVersion: '0.1.2', schemaGen, apiGen, extra: 'manifest metadata',
  }))
  zip.file('project.json', JSON.stringify({ rootNode, extra: 'project metadata' }))
  zip.file('assets/data.bin', assetContent)
  return zip.generateAsync({ type: 'uint8array' })
}

describe('Mebaco project migration', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.open.mockResolvedValue(sourcePath)
    mocks.confirm.mockResolvedValue(true)
    mocks.save.mockResolvedValue(newPath)
    mocks.writeNew.mockResolvedValue(undefined)
  })

  it('saves an independent Gen 3 copy with original assets and opens it only on a later request', async () => {
    const source = await makeFile(1)
    mocks.read.mockResolvedValueOnce(source)

    await expect(ProjectFile.openFile()).resolves.toBe(false)
    expect(mocks.confirm).toHaveBeenCalledOnce()
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: newPath }))
    expect(mocks.writeNew).toHaveBeenCalledOnce()
    expect(mocks.replaceRoot).not.toHaveBeenCalled()
    expect(mocks.markSaved).not.toHaveBeenCalled()
    expect(mocks.clearVerification).not.toHaveBeenCalled()

    const [destination, bytes] = mocks.writeNew.mock.calls[0] as [string, Uint8Array]
    expect(destination).toBe(newPath)
    const zip = await JSZip.loadAsync(bytes)
    expect(await zip.file('assets/data.bin')?.async('uint8array')).toEqual(assetContent)
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'))
    expect(manifest).toEqual({
      format: 'mebaco', appVersion: APP_VERSION, schemaGen: SCHEMA_GEN, apiGen: API_GEN, extra: 'manifest metadata',
    })
    const result = JSON.parse(await zip.file('project.json')!.async('string'))
    expect(result.extra).toBe('project metadata')
    expect(result.rootNode.element.projectId).toBe('same-project')
    expect(result.rootNode.children[0]).toMatchObject({ id: 15 })
    expect(result.rootNode.children[0].element).toEqual({ kind: 'debug-log', level: 'warn', overrides: [] })
    expect(result.rootNode.children[1]).toMatchObject({
      id: 16, element: { kind: 'release' }, children: [{ id: 17, element: { kind: 'bundles' } }],
    })
    const original = await JSZip.loadAsync(source)
    expect(JSON.parse(await original.file('manifest.json')!.async('string')).schemaGen).toBe(1)

    mocks.open.mockResolvedValueOnce(newPath)
    mocks.read.mockResolvedValueOnce(bytes)
    await expect(ProjectFile.openFile()).resolves.toBe(true)
    expect(mocks.replaceRoot).toHaveBeenCalledWith(result.rootNode)
    expect(mocks.confirm).toHaveBeenCalledOnce()
    expect(mocks.writeNew).toHaveBeenCalledOnce()
  })

  it('does not write or open anything if either migration dialog is cancelled', async () => {
    mocks.read.mockResolvedValue(await makeFile(1))
    mocks.confirm.mockResolvedValueOnce(false)
    await expect(ProjectFile.openFile()).resolves.toBe(false)
    expect(mocks.save).not.toHaveBeenCalled()

    mocks.save.mockResolvedValueOnce(null)
    await expect(ProjectFile.openFile()).resolves.toBe(false)
    expect(mocks.writeNew).not.toHaveBeenCalled()
    expect(mocks.replaceRoot).not.toHaveBeenCalled()
    expect(mocks.showToast).not.toHaveBeenCalled()
  })

  it('uses an exclusive write even if the original path is selected', async () => {
    mocks.read.mockResolvedValueOnce(await makeFile(1))
    mocks.save.mockResolvedValueOnce(sourcePath)
    mocks.writeNew.mockRejectedValueOnce('file already exists')
    await expect(ProjectFile.openFile()).rejects.toThrow('file already exists')
    expect(mocks.writeNew).toHaveBeenCalledWith(sourcePath, expect.any(Uint8Array))
    expect(mocks.showToast).not.toHaveBeenCalled()
    expect(mocks.replaceRoot).not.toHaveBeenCalled()
  })

  it.each([
    { generation: SCHEMA_GEN + 1, root: projectNode(), apiGen: API_GEN, error: /newer version/ },
    { generation: 1, root: { id: 1 }, apiGen: API_GEN, error: /Invalid project data/ },
    { generation: '1', root: projectNode(), apiGen: API_GEN, error: /valid Mebaco project manifest/ },
    { generation: 1, root: projectNode(), apiGen: API_GEN + 1, error: /API generation/ },
  ])('rejects unsupported or invalid data before offering migration ($generation, $apiGen)', async ({ generation, root, apiGen, error }) => {
    mocks.read.mockResolvedValueOnce(await makeFile(generation, root, apiGen))
    await expect(ProjectFile.openFile()).rejects.toThrow(error)
    expect(mocks.confirm).not.toHaveBeenCalled()
    expect(mocks.save).not.toHaveBeenCalled()
    expect(mocks.replaceRoot).not.toHaveBeenCalled()
  })

  it('keeps log rules already saved during Gen 1 development and identifies missing steps', () => {
    const overrides = [{ nodeId: 15, level: 'debug', scope: 'subtree' }]
    const root = projectNode({ ...legacyLog, overrides }) as TreeNode.Node
    expect(() => migrateProjectTree(root, 1, SCHEMA_GEN + 1)).toThrow('Gen 3 → Gen 4')
    expect(root.children[0].element).toEqual({ kind: 'debug-log', level: 'warn', overrides })
  })

  it('adds empty Asset containers and imports when opening a Gen 2 project', async () => {
    const root: TreeNode.Node = { id: 1, element: { kind: 'project' }, isOpen: true, children: [
      { id: 2, element: { kind: 'common' }, isOpen: true, children: [] },
      { id: 3, element: { kind: 'app', id: 'inventory', appId: 'inventory-id' }, isOpen: true, children: [
        { id: 4, element: { kind: 'imports' }, isOpen: true, children: [
          { id: 5, element: { kind: 'resource-imports', resourceIds: ['existing-resource'] }, isOpen: true, children: [] },
        ] },
      ] },
    ] }
    mocks.read.mockResolvedValueOnce(await makeFile(2, root))
    await expect(ProjectFile.openFile()).resolves.toBe(false)
    const zip = await JSZip.loadAsync(mocks.writeNew.mock.calls[0][1])
    const { projectJson } = await ProjectFile.readProject(zip)
    const [common, app] = projectJson.rootNode.children
    expect(common.children[0]).toMatchObject({ id: 6, element: { kind: 'assets' }, children: [] })
    expect(app.children[0].children.map(({ element }) => element)).toEqual([
      { kind: 'resource-imports', resourceIds: ['existing-resource'] },
      { kind: 'asset-imports', assetIds: [] },
    ])
    expect(mocks.replaceRoot).not.toHaveBeenCalled()
  })
})
