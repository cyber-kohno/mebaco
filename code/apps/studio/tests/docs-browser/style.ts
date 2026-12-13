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
import Text from '@system/model/view/text'
import ReferenceGraphController from '@system/workspace/reference/reference-graph-controller'
import TreeStore from '@system/workspace/tree/state'

const child = (parentId: number, kind: TreeNode.Node['element']['kind']) => {
  const result = TreeNode.findNode(get(TreeStore.rootNode), parentId)
    ?.children.find(({ element }) => element.kind === kind)
  if (result == null) throw new Error(`Expected ${kind} under node-${parentId}.`)
  return result
}

const populateStyleExample = (twoButtons = false) => {
  const rootId = get(TreeStore.rootNode).id
  const apps = child(rootId, 'apps')
  const appId = TreeStore.addChildAndGetId(apps.id, App.create('style-demo'))
  const appDeclares = child(appId, 'declares')
  const components = child(appDeclares.id, 'components')
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(components.id, main)
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

  const common = child(rootId, 'common')
  const commonDeclares = child(common.id, 'declares')
  const styles = child(commonDeclares.id, 'styles')
  const alignment = twoButtons
    ? [['display', 'flex'], ['align-items', 'center'], ['justify-content', 'center'], ['gap', '16px']]
    : [['display', 'grid'], ['place-items', 'center']]
  const layout = Style.create('example-layout', [
    ...alignment,
    ['min-height', '100%'],
    ['background-color', '#f4f8ff'],
  ].map(([property, value]) => ({ type: 'declaration', property, value: { type: 'literal', value } })))
  TreeStore.addChild(styles.id, layout)
  const elements = child(mainId, 'elements')
  const layoutId = TreeStore.addChildAndGetId(elements.id, Tag.create('div', '', [{
    referenceId: crypto.randomUUID(), styleId: layout.styleId, arguments: [],
  }]))
  const buttonId = TreeStore.addChildAndGetId(layoutId, Tag.create('button', ''))
  TreeStore.addChild(buttonId, Text.createLiteral('保存する'))
  const publishButtonId = twoButtons ? TreeStore.addChildAndGetId(layoutId, Tag.create('button', '')) : undefined
  if (publishButtonId != null) TreeStore.addChild(publishButtonId, Text.createLiteral('公開する'))

  const expanded = new Set([
    rootId, apps.id, appId, appDeclares.id, components.id, mainId, elements.id,
    layoutId, common.id, commonDeclares.id, styles.id,
  ])
  const frame = (node: TreeNode.Node): TreeNode.Node => ({
    ...node,
    isOpen: expanded.has(node.id),
    children: node.children.map(frame),
  })
  TreeStore.rootNode.update(frame)
  ReferenceGraphController.close()
  return { stylesId: styles.id, buttonId, publishButtonId }
}

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    default:
      throw new Error(`Unexpected Tauri command in the Style fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { populateStyleExample })
