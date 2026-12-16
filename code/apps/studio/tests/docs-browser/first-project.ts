import { mount } from 'svelte'
import { get } from 'svelte/store'
import { mockIPC } from '@tauri-apps/api/mocks'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import TreeNode from '@system/model/tree/tree-node'
import Style from '@system/model/view/style/style'
import Tag from '@system/model/view/tag'
import TreeStore from '@system/workspace/tree/state'
import ReferenceGraphController from '@system/workspace/reference/reference-graph-controller'

const child = (parentId: number, kind: TreeNode.Node['element']['kind']) => {
  const parent = TreeNode.findNode(get(TreeStore.rootNode), parentId)
  const node = parent?.children.find(({ element }) => element.kind === kind)
  if (node == null) throw new Error(`Expected ${kind} under node-${parentId}.`)
  return node
}

const populateCounter = () => {
  const root = get(TreeStore.rootNode)
  const apps = child(root.id, 'apps')
  const appId = TreeStore.addChildAndGetId(apps.id, App.create('counter'))
  const declares = child(appId, 'declares')
  const components = child(declares.id, 'components')
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(components.id, main)
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

  const store = child(mainId, 'store')
  const states = child(store.id, 'states')
  const elements = child(mainId, 'elements')
  const common = child(root.id, 'common')
  const commonDeclares = child(common.id, 'declares')
  const styles = child(commonDeclares.id, 'styles')
  const counterText = Style.create('counter-text', [{
    type: 'declaration',
    property: 'font-size',
    value: { type: 'literal', value: '16px' },
  }])
  TreeStore.addChild(styles.id, counterText)
  const textStyle = (): Tag.StyleApplication => ({
    referenceId: crypto.randomUUID(),
    styleId: counterText.styleId,
    arguments: [],
  })
  const paragraphId = TreeStore.addChildAndGetId(elements.id, Tag.create('p', '', [textStyle()]))
  const expandedIds = new Set([
    root.id, apps.id, appId, declares.id, components.id, mainId, store.id,
    states.id, elements.id, paragraphId,
  ])
  const setExpansion = (node: TreeNode.Node): TreeNode.Node => ({
    ...node,
    isOpen: expandedIds.has(node.id),
    children: node.children.map(setExpansion),
  })
  TreeStore.rootNode.update(setExpansion)
  TreeStore.selectedNodeId.set(appId)
  return {
    projectId: root.id, appsId: apps.id, appId, declaresId: declares.id, componentsId: components.id,
    mainId, storeId: store.id, statesId: states.id, elementsId: elements.id, paragraphId, entryId: entry.id,
  }
}

const prepareCounterButton = (elementsId: number) => {
  const button = TreeNode.findNode(get(TreeStore.rootNode), elementsId)?.children.find(({ element }) => (
    element.kind === 'tag' && element.tagName === 'button'
  ))
  if (button == null || button.element.kind !== 'tag') throw new Error('Expected the Counter button.')
  const common = child(get(TreeStore.rootNode).id, 'common')
  const styles = child(child(common.id, 'declares').id, 'styles')
  const style = child(styles.id, 'style').element
  if (style.kind !== 'style') throw new Error('Expected the Counter text style.')
  TreeStore.updateElement(button.id, {
    ...button.element,
    styles: [{ referenceId: crypto.randomUUID(), styleId: style.styleId, arguments: [] }],
  })
  return button.id
}

const getCounterRows = (statesId: number, paragraphId: number, buttonId: number) => ({
  stateId: child(statesId, 'state').id,
  valueId: child(paragraphId, 'text').id,
  labelId: child(buttonId, 'text').id,
})

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    default:
      throw new Error(`Unexpected Tauri command in the tutorial fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
const getTutorialNodes = () => {
  const nodes: { id: number; kind: TreeNode.Node['element']['kind']; parent: number | null }[] = []
  const collect = (node: TreeNode.Node, parent: number | null) => {
    nodes.push({ id: node.id, kind: node.element.kind, parent })
    node.children.forEach((child) => collect(child, node.id))
  }
  collect(get(TreeStore.rootNode), null)
  return nodes
}

Object.assign(window, {
  populateCounter, prepareCounterButton, getCounterRows, getTutorialNodes,
  closeReferenceGraph: ReferenceGraphController.close,
})
