import type Assets from '@system/model/asset/assets'
import type ElementDefinition from '../element-definition'
import ActionMenuState from '@system/ui/action-menu/action-menu-state'
import ElementDialog from '@system/workspace/element-editor/element-dialog-controller'
import AssetElementDefinition from './asset-element-definition'

namespace AssetsElementDefinition {
  export const definition = {
    kind: 'assets',
    treeLabel: { type: 'static', kindText: 'Assets', tone: 'manager' },
    getContextMenu: (context) => {
      const { action } = ActionMenuState.createFactory()
      return [action('Add Asset', () => ElementDialog.openCreate(
        context.node.id, AssetElementDefinition.createSchema(AssetElementDefinition.names(context.node.children)),
      ))]
    },
    childSlots: [],
    canDisable: false,
  } satisfies ElementDefinition.Definition<Assets.Element>
}

export default AssetsElementDefinition
