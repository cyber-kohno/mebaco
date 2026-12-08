import Asset from '@system/model/asset/asset'
import type ElementDefinition from '../element-definition'
import type ElementEditSchema from '@system/workspace/element-editor/element-edit-schema'
import ElementDialog from '@system/workspace/element-editor/element-dialog-controller'
import ActionMenuState from '@system/ui/action-menu/action-menu-state'
import AssetTreeLabel from '@system/workspace/tree/label/asset/AssetTreeLabel.svelte'

namespace AssetElementDefinition {
  export const names = (children: readonly { element: unknown }[]): string[] => children.flatMap(({ element }) => {
    const asset = element as Partial<Asset.Element>
    return asset.kind === 'asset' && asset.id != null ? [asset.id] : []
  })

  const readContent = (value: string): Asset.Content | null => value === '' ? null : JSON.parse(value) as Asset.Content

  export const createSchema = (reservedNames: readonly string[]): ElementEditSchema.Schema<Asset.Element> => ({
    createTitle: 'Create Asset',
    updateTitle: 'Update Asset',
    fields: [
      { type: 'text', key: 'id', label: 'Id', width: 'id', required: true, charset: 'jsIdentifier', minLength: 1, maxLength: 32, reservedNames },
      { type: 'select', key: 'assetType', label: 'Type', required: true, defaultValue: 'file',
        disabledWhileAssetContent: 'content', options: [{ value: 'file', label: 'File' }, { value: 'directory', label: 'Folder' }] },
      { type: 'assetContent', key: 'content', label: 'Contents', typeKey: 'assetType' },
    ],
    createPreview: () => Asset.create('asset', 'file'),
    getInitialValues: (element) => ({ id: element.id, assetType: element.type, content: element.content == null ? '' : JSON.stringify(element.content) }),
    create: (values) => ({ ...Asset.create(values.id, values.assetType === 'directory' ? 'directory' : 'file'), content: readContent(values.content) }),
    update: (element, values) => ({
      ...element,
      id: values.id,
      type: values.assetType === 'directory' ? 'directory' : 'file',
      content: readContent(values.content),
    }),
  })

  export const definition = {
    kind: 'asset',
    treeLabel: { type: 'component', Component: AssetTreeLabel },
    search: { getIdText: (element) => element.id },
    getContextMenu: (context) => {
      const { action } = ActionMenuState.createFactory()
      const reserved = names((context.parentNode?.children ?? []).filter((node) => node.id !== context.node.id))
      return [
        action('Modify', () => ElementDialog.openUpdate(context.node.id, context.element, createSchema(reserved))),
        action('Delete', () => import('@system/workspace/tree/state').then(({ default: store }) => store.removeNode(context.node.id)), 'danger'),
      ]
    },
    childSlots: [],
    canDisable: false,
    reorderGroup: 'siblings',
  } satisfies ElementDefinition.Definition<Asset.Element>
}

export default AssetElementDefinition
