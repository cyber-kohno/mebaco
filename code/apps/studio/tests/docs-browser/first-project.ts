import { mount } from 'svelte'
import { get } from 'svelte/store'
import { mockIPC } from '@tauri-apps/api/mocks'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import TreeNode from '@system/model/tree/tree-node'
import State from '@system/model/variable/state'
import Style from '@system/model/view/style/style'
import Tag from '@system/model/view/tag'
import Text from '@system/model/view/text'
import TreeStore from '@system/workspace/tree/state'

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
  const stateId = TreeStore.addChildAndGetId(states.id, State.create({
    id: 'count',
    valueType: { type: 'number' },
    nullable: false,
    initial: { type: 'literal', value: '0' },
  }))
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
  const valueId = TreeStore.addChildAndGetId(paragraphId, Text.createFormula('String($state.count)'))
  const buttonId = TreeStore.addChildAndGetId(elements.id, Tag.create('button', '', [textStyle()], [{
    type: 'event',
    name: 'click',
    preventDefault: false,
    stopPropagation: false,
    action: { type: 'script', source: '$state.count += 1;' },
  }]))
  const labelId = TreeStore.addChildAndGetId(buttonId, Text.createLiteral('+1'))
  const expandedIds = new Set([
    root.id, apps.id, appId, declares.id, components.id, mainId, store.id,
    states.id, elements.id, paragraphId, buttonId,
  ])
  const setExpansion = (node: TreeNode.Node): TreeNode.Node => ({
    ...node,
    isOpen: expandedIds.has(node.id),
    children: node.children.map(setExpansion),
  })
  TreeStore.rootNode.update(setExpansion)
  TreeStore.selectedNodeId.set(appId)
  return { appId, mainId, stateId, valueId, labelId, entryId: entry.id }
}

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
Object.assign(window, { populateCounter })
