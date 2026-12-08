import type ElementDefinition from '../../element-definition'
import type ElementEditSchema from '@system/workspace/element-editor/element-edit-schema'
import ActionMenuState from '@system/ui/action-menu/action-menu-state'
import ElementDialog from '@system/workspace/element-editor/element-dialog-controller'
import type TreeNode from '@system/model/tree/tree-node'
import ImportItemsTreeLabel from '@system/workspace/tree/label/app/import/ImportItemsTreeLabel.svelte'
import AssetImportCatalog from '@system/model/app/import/asset-import-catalog'
import type AssetImports from '@system/model/app/import/asset-imports'

namespace AssetImportsElementDefinition {
  export const createSchema = (root: TreeNode.Node): ElementEditSchema.Schema<AssetImports.Element> => ({
    createTitle: 'Create Asset Imports',
    updateTitle: 'Update Asset Imports',
    fields: [{
      type: 'resourceImports', itemLabel: 'Asset', key: 'assetIds', label: 'Assets', defaultValue: '[]',
      options: AssetImportCatalog.collect(root).map(({ element }) => ({ value: element.assetId, label: element.id })),
    }],
    getInitialValues: (element) => ({ assetIds: JSON.stringify(element.assetIds) }),
    create: (values) => ({ kind: 'asset-imports', assetIds: JSON.parse(values.assetIds) as string[] }),
    update: (element, values) => ({ ...element, assetIds: JSON.parse(values.assetIds) as string[] }),
  })

  export const definition = {
    kind: 'asset-imports',
    treeLabel: { type: 'component', Component: ImportItemsTreeLabel },
    getContextMenu: (context) => {
      const { action } = ActionMenuState.createFactory()
      return [action('Modify', () => ElementDialog.openUpdate(
        context.node.id, context.element, createSchema(context.rootNode),
      ))]
    },
    childSlots: [],
    canDisable: false,
  } satisfies ElementDefinition.Definition<AssetImports.Element>
}

export default AssetImportsElementDefinition
