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
  const node = TreeNode.findNode(get(TreeStore.rootNode), parentId)?.children.find(({ element }) => element.kind === kind)
  if (node == null) throw new Error(`Missing ${kind} under ${parentId}`)
  return node.id
}

const populateUiExample = () => {
  const root = get(TreeStore.rootNode).id
  const apps = child(root, 'apps')
  const app = TreeStore.addChildAndGetId(apps, App.create('work-request'))
  const declares = child(app, 'declares')
  const components = child(declares, 'components')
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(components, main)
  const entry = child(app, 'entry')
  const entryElement = TreeNode.findNode(get(TreeStore.rootNode), entry)!.element
  if (entryElement.kind !== 'entry') throw new Error('Expected Entry')
  TreeStore.updateElement(entry, { ...entryElement, componentId: main.componentId })

  const common = child(root, 'common')
  const styles = child(child(common, 'declares'), 'styles')
  const style = (id: string, declarations: string[][]): Tag.StyleApplication[] => {
    const definition = Style.create(id, declarations.map(([property, value]) => ({
      type: 'declaration', property, value: { type: 'literal', value },
    })))
    TreeStore.addChild(styles, definition)
    return [{ referenceId: crypto.randomUUID(), styleId: definition.styleId, arguments: [] }]
  }
  const panel = style('request-panel', [
    ['display', 'flex'], ['flex-direction', 'column'], ['gap', '12px'], ['padding', '24px'],
    ['width', '360px'], ['background-color', '#f1f6f5'], ['border-radius', '12px'],
  ])
  const title = style('request-title', [['font-size', '24px'], ['color', '#174d40']])
  const text = style('request-text', [['font-size', '16px'], ['color', '#174d40']])
  const field = style('request-field', [
    ['font-size', '16px'], ['padding', '10px'], ['border', '1px solid #8daea5'],
    ['border-radius', '6px'], ['background-color', 'white'],
  ])
  const buttonStyle = style('request-button', [
    ['font-size', '16px'], ['padding', '10px'], ['background-color', '#174d40'],
    ['color', 'white'], ['border', '0'], ['border-radius', '6px'],
  ])
  const elements = child(mainId, 'elements')
  const container = TreeStore.addChildAndGetId(elements, Tag.create('div', '', panel))
  const heading = TreeStore.addChildAndGetId(container, Tag.create('h2', '', title))
  TreeStore.addChild(heading, Text.createLiteral('作業依頼'))
  const group = TreeStore.addChildAndGetId(container, Tag.create('div', '', style('request-field-group', [
    ['display', 'flex'], ['flex-direction', 'column'], ['gap', '6px'],
  ])))
  const label = TreeStore.addChildAndGetId(group, Tag.create('label', '', text, [
    { type: 'attribute', name: 'for', value: { type: 'literal', value: 'task' } },
  ]))
  TreeStore.addChild(label, Text.createLiteral('作業内容'))
  const input = TreeStore.addChildAndGetId(group, Tag.create('input', '', field, [
    { type: 'attribute', name: 'id', value: { type: 'literal', value: 'task' } },
    { type: 'attribute', name: 'placeholder', value: { type: 'literal', value: '作業内容を入力' } },
  ]))
  const button = TreeStore.addChildAndGetId(container, Tag.create('button', '', buttonStyle, [
    { type: 'attribute', name: 'type', value: { type: 'literal', value: 'button' } },
  ]))
  const buttonText = TreeStore.addChildAndGetId(button, Text.createLiteral('登録'))

  const expanded = new Set([root, apps, app, declares, components, mainId, elements, container, heading, group, label, button])
  const frame = (node: TreeNode.Node): TreeNode.Node => ({
    ...node, isOpen: expanded.has(node.id), children: node.children.map(frame),
  })
  TreeStore.rootNode.update(frame)
  TreeStore.selectedNodeId.set(app)
  ReferenceGraphController.close()
  return { app, elements, container, heading, group, label, input, button, buttonText }
}

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request': return null
    case 'edit_history_clear':
    case 'edit_history_record': return
    default: throw new Error(`Unexpected Tauri command: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { populateUiExample })
