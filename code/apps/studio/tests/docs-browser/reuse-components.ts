import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import Slot from '@system/model/component/slot'
import Slots from '@system/model/component/slots'
import SlotUse from '@system/model/component/slot-use'
import ValueProp from '@system/model/component/value-prop'
import TreeNode from '@system/model/tree/tree-node'
import Style from '@system/model/view/style/style'
import Tag from '@system/model/view/tag'
import Text from '@system/model/view/text'
import ReferenceGraphController from '@system/workspace/reference/reference-graph-controller'
import TreeStore from '@system/workspace/tree/state'
import TreeViewportController from '@system/workspace/tree/tree-viewport-controller'

const child = (parentId: number, kind: TreeNode.Node['element']['kind']) => {
  const result = TreeNode.findNode(get(TreeStore.rootNode), parentId)
    ?.children.find(({ element }) => element.kind === kind)
  if (result == null) throw new Error(`Expected ${kind} under node-${parentId}.`)
  return result
}

const populatePanels = () => {
  const rootId = get(TreeStore.rootNode).id
  const apps = child(rootId, 'apps')
  const appId = TreeStore.addChildAndGetId(apps.id, App.create('reuse-demo'))
  const components = child(child(appId, 'declares').id, 'components')
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(components.id, main)
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

  const common = child(rootId, 'common')
  const styles = child(child(common.id, 'declares').id, 'styles')
  const defineStyle = (id: string, properties: Record<string, string>) => {
    const style = Style.create(id, Object.entries(properties).map(([property, value]) => ({
      type: 'declaration', property, value: { type: 'literal', value },
    })))
    TreeStore.addChild(styles.id, style)
    return style.styleId
  }
  const headingStyle = defineStyle('panel-heading', { 'font-size': '20px', margin: '16px 16px 6px' })
  defineStyle('panel-body', { 'font-size': '16px', margin: '0 16px 18px' })
  const useStyle = (styleId: string): Tag.StyleApplication[] => [{
    referenceId: crypto.randomUUID(), styleId, arguments: [],
  }]

  const panel = Component.create('Panel')
  const panelId = TreeStore.addChildAndGetId(components.id, panel)
  const props = child(panelId, 'props')
  const title = ValueProp.create('title', { type: 'string' })
  const titleId = TreeStore.addChildAndGetId(props.id, title)
  const elements = child(panelId, 'elements')
  const headingId = TreeStore.addChildAndGetId(elements.id, Tag.create('h2', '', useStyle(headingStyle)))
  TreeStore.addChild(headingId, Text.createFormula('$props.title'))

  const mainElements = child(mainId, 'elements')
  const useIds = ['1つ目のパネル', '2つ目のパネル'].map((titleValue) => (
    TreeStore.addChildAndGetId(mainElements.id, {
      kind: 'component-use',
      componentId: panel.componentId,
      propBindings: [{ kind: 'value', propId: title.propId, source: { type: 'literal', value: titleValue } }],
    })
  ))
  const slotsId = TreeStore.addChildAndGetId(panelId, Slots.create(), 1)
  const body = Slot.create('body')
  const slotId = TreeStore.addChildAndGetId(slotsId, body)
  const slotUseId = TreeStore.addChildAndGetId(elements.id, SlotUse.create(body.slotId))

  const expandedIds = new Set([panelId, props.id, slotsId, elements.id, headingId])
  const frame = (node: TreeNode.Node): TreeNode.Node => ({
    ...node,
    isOpen: expandedIds.has(node.id),
    children: node.children.map(frame),
  })
  TreeStore.rootNode.update(frame)
  TreeViewportController.setViewRootNodeId(get(TreeStore.rootNode), panelId)
  TreeStore.selectedNodeId.set(panelId)
  ReferenceGraphController.close()
  return { definitionIds: [panelId, titleId, slotId, slotUseId], mainId, mainElementsId: mainElements.id, useIds }
}

const showPanelCallers = (mainId: number) => {
  const elements = child(mainId, 'elements')
  TreeStore.transformNode(mainId, (node) => {
    node.isOpen = true
    return true
  })
  TreeStore.transformNode(elements.id, (node) => {
    node.isOpen = true
    return true
  })
  TreeStore.selectedNodeId.set(mainId)
  TreeViewportController.setViewRootNodeId(get(TreeStore.rootNode), mainId)
}

const getCallerSlot = (useId: number) => {
  const slots = child(useId, 'slot-contents')
  return { slotsId: slots.id, bodyId: child(slots.id, 'slot-content').id }
}

const getCallerParagraphId = (bodyId: number) => child(bodyId, 'tag').id

const getCallerTextId = (paragraphId: number) => child(paragraphId, 'text').id

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    default:
      throw new Error(`Unexpected Tauri command in the Panel fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { populatePanels, showPanelCallers, getCallerSlot, getCallerParagraphId, getCallerTextId })
