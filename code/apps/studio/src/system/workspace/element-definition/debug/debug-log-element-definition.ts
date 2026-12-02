import type ElementDefinition from '@system/workspace/element-definition/element-definition'
import type ElementEditSchema from '@system/workspace/element-editor/element-edit-schema'
import ActionMenuState from '@system/ui/action-menu/action-menu-state'
import ElementDialog from '@system/workspace/element-editor/element-dialog-controller'
import DebugLogTreeLabel from '@system/workspace/tree/label/debug/DebugLogTreeLabel.svelte'
import DebugLog from '@system/model/debug/debug-log'
import { readOverrides } from '@system/workspace/element-editor/debug/debug-log-overrides'

namespace DebugLogElementDefinition {
  const fromValues = (values: Record<string, string>): DebugLog.Element => ({
    kind: 'debug-log',
    level: DebugLog.parseLevel(values.level),
    overrides: readOverrides(values.overrides),
  })

  export const createSchema = (): ElementEditSchema.Schema<DebugLog.Element> => ({
    createTitle: 'Create Log',
    updateTitle: 'Update Log',
    fields: [
      {
        type: 'select',
        key: 'level',
        label: 'Log level',
        defaultValue: 'info',
        required: true,
        options: DebugLog.levels.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) })),
      },
      { type: 'debugLogOverrides', key: 'overrides', label: 'Local log levels', defaultValue: '[]' },
    ],
    getInitialValues: (element) => ({
      level: element.level,
      overrides: JSON.stringify((element.overrides ?? []).map((rule) => ({ ...rule, nodeId: String(rule.nodeId) }))),
    }),
    create: fromValues,
    update: (_, values) => fromValues(values),
  })

  export const definition = {
    kind: 'debug-log',
    treeLabel: { type: 'component', Component: DebugLogTreeLabel },
    getContextMenu: (context) => {
      const { action } = ActionMenuState.createFactory()
      return [action('Modify', () => ElementDialog.openUpdate(
        context.node.id,
        context.element,
        createSchema(),
      ))]
    },
    childSlots: [],
    canDisable: false,
  } satisfies ElementDefinition.Definition<DebugLog.Element>
}

export default DebugLogElementDefinition
