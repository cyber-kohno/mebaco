import { afterEach, describe, expect, it } from 'vitest'
import { get } from 'svelte/store'
import ElementDialog from './element-dialog-controller'
import { elementDialogStore } from './element-dialog-store'
import type ElementEditSchema from './element-edit-schema'
import type MebacoElement from '@system/model/element/element'
import Asset from '@system/model/asset/asset'
import AssetContent from '@system/project/asset-content'

const element: MebacoElement.Element = { kind: 'text', source: { type: 'literal', value: 'saved' } }
const schema: ElementEditSchema.Schema<MebacoElement.Element> = {
  createTitle: 'Create', updateTitle: 'Update', fields: [],
  getInitialValues: () => ({}), create: () => element, update: () => element,
}

describe('Element dialog session identity', () => {
  afterEach(() => {
    ElementDialog.close()
    AssetContent.replaceProject()
  })

  it('invalidates a pending update session on close and reopen, even for the same node', async () => {
    ElementDialog.openUpdate(1, element, schema)
    const previous = get(elementDialogStore)!
    expect(ElementDialog.isCurrent(previous)).toBe(true)
    let finishPreflight!: () => void
    const preflight = new Promise<void>((resolve) => { finishPreflight = resolve })
    const pending = preflight.then(() => ElementDialog.isCurrent(previous))
    ElementDialog.close()
    expect(ElementDialog.isCurrent(previous)).toBe(false)
    ElementDialog.openUpdate(1, element, schema)
    expect(ElementDialog.isCurrent(get(elementDialogStore)!)).toBe(true)
    finishPreflight()
    await expect(pending).resolves.toBe(false)
  })

  it('discards a canceled upload and only publishes files when the asset edit is committed', async () => {
    const project = AssetContent.project()
    const oldBytes = Uint8Array.of(1)
    const newBytes = Uint8Array.of(2)
    const oldContent = await AssetContent.create('file', 'asset.txt', new Map([['asset.txt', oldBytes]]), [], project)
    const oldAsset = { ...Asset.create('asset', 'file'), content: oldContent }
    const pending: AssetContent.Store = new Map()
    const newContent = await AssetContent.create('file', 'asset.txt', new Map([['asset.txt', newBytes]]), [], pending)
    const newAsset = { ...oldAsset, content: newContent }

    ElementDialog.openUpdate(1, oldAsset, schema)
    const canceled = get(elementDialogStore)!
    expect(ElementDialog.stageAssetFiles(canceled, pending)).toBe(true)
    expect(project.has(newContent.hash)).toBe(false)
    ElementDialog.close()

    ElementDialog.openUpdate(1, oldAsset, schema)
    const reopened = get(elementDialogStore)!
    expect(ElementDialog.stageAssetFiles(canceled, pending)).toBe(false)
    ElementDialog.commitAssetFiles(reopened, newAsset)
    expect(project.has(newContent.hash)).toBe(false)
    expect(AssetContent.getFile(project, oldContent.files[0]!)).toBe(oldBytes)

    expect(ElementDialog.stageAssetFiles(reopened, pending)).toBe(true)
    ElementDialog.commitAssetFiles(reopened, newAsset)
    ElementDialog.close()
    expect(AssetContent.getFile(project, newContent.files[0]!)).toBe(newBytes)
    expect(AssetContent.getFile(project, oldContent.files[0]!)).toBe(oldBytes)
  })
})
