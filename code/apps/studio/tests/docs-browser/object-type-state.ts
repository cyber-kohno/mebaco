import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import TreeNode from '@system/model/tree/tree-node'
import Style from '@system/model/view/style/style'
import Tag from '@system/model/view/tag'
import TreeStore from '@system/workspace/tree/state'

const child = (parentId: number, kind: TreeNode.Node['element']['kind']) => {
  const node = TreeNode.findNode(get(TreeStore.rootNode), parentId)
    ?.children.find(({ element }) => element.kind === kind)
  if (node == null) throw new Error(`Expected ${kind} under node-${parentId}.`)
  return node
}

const populateProfileApp = (appName = 'profile-demo') => {
  const rootId = get(TreeStore.rootNode).id
  const appsId = child(rootId, 'apps').id
  const appId = TreeStore.addChildAndGetId(appsId, App.create(appName))
  const declares = child(appId, 'declares')
  const typesId = child(declares.id, 'types').id
  const componentsId = child(declares.id, 'components').id
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(componentsId, main)
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

  const storeId = child(mainId, 'store').id
  const statesId = child(storeId, 'states').id
  const elementsId = child(mainId, 'elements').id
  const common = child(rootId, 'common')
  const styles = child(child(common.id, 'declares').id, 'styles')
  const style = Style.create('profile-text', [
    { type: 'declaration', property: 'font-size', value: { type: 'literal', value: '20px' } },
    { type: 'declaration', property: 'margin', value: { type: 'literal', value: '20px' } },
  ])
  TreeStore.addChild(styles.id, style)
  const paragraphId = TreeStore.addChildAndGetId(elementsId, Tag.create('p', '', [{
    referenceId: crypto.randomUUID(), styleId: style.styleId, arguments: [],
  }]))

  const openIds = new Set([rootId, appsId, appId, declares.id, typesId, componentsId, mainId, storeId, statesId, elementsId])
  const expand = (node: TreeNode.Node): TreeNode.Node => ({
    ...node, isOpen: openIds.has(node.id), children: node.children.map(expand),
  })
  TreeStore.rootNode.update(expand)
  return { appId, typesId, statesId, paragraphId }
}

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    default:
      throw new Error(`Unexpected Tauri command in the Object Type fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { populateProfileApp })
