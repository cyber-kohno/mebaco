import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import Conditional from '@system/model/directive/conditional'
import Loop from '@system/model/directive/loop'
import TreeNode from '@system/model/tree/tree-node'
import State from '@system/model/variable/state'
import Variable from '@system/model/variable/variable'
import Style from '@system/model/view/style/style'
import Tag from '@system/model/view/tag'
import Text from '@system/model/view/text'
import TreeStore from '@system/workspace/tree/state'

const child = (parentId: number, kind: TreeNode.Node['element']['kind']) => {
  const node = TreeNode.findNode(get(TreeStore.rootNode), parentId)
    ?.children.find(({ element }) => element.kind === kind)
  if (node == null) throw new Error(`Expected ${kind} under node-${parentId}.`)
  return node
}

const attribute = (name: string, value: string): Tag.HtmlAttribute => ({
  type: 'attribute', name, value: { type: 'literal', value },
})

const populateSearchableList = () => {
  const rootId = get(TreeStore.rootNode).id
  const appsId = child(rootId, 'apps').id
  const appId = TreeStore.addChildAndGetId(appsId, App.create('fruit-search'))
  const declaresId = child(appId, 'declares').id
  const componentsId = child(declaresId, 'components').id
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(componentsId, main)
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

  const storeId = child(mainId, 'store').id
  TreeStore.addChild(child(storeId, 'states').id, State.create({
    id: 'query', valueType: { type: 'string' }, nullable: false, initial: { type: 'default' },
  }))
  TreeStore.addChild(child(mainId, 'retention').id, Variable.create('matches', 'const', { type: 'inferred' }, `
['りんご', '青りんご', 'みかん', 'バナナ']
  .filter((fruit) => fruit.includes($state.query.trim()))`.trim()))

  const commonId = child(rootId, 'common').id
  const stylesId = child(child(commonId, 'declares').id, 'styles').id
  const style = Style.create('search-page', [
    { type: 'declaration', property: 'font-size', value: { type: 'literal', value: '16px' } },
    { type: 'declaration', property: 'padding', value: { type: 'literal', value: '20px' } },
  ])
  TreeStore.addChild(stylesId, style)

  const elementsId = child(mainId, 'elements').id
  const panelId = TreeStore.addChildAndGetId(elementsId, Tag.create('div', '', [{
    referenceId: crypto.randomUUID(), styleId: style.styleId, arguments: [],
  }]))
  const headingId = TreeStore.addChildAndGetId(panelId, Tag.create('h1', ''))
  TreeStore.addChild(headingId, Text.createLiteral('果物一覧'))
  const inputId = TreeStore.addChildAndGetId(panelId, Tag.create('input', '', [], [
    attribute('type', 'text'),
    attribute('placeholder', '果物を検索'),
    attribute('aria-label', '果物を検索'),
    {
      type: 'event', name: 'input', preventDefault: false, stopPropagation: false,
      action: { type: 'script', source: '$state.query = $event.target.value' },
    },
  ]))
  const listId = TreeStore.addChildAndGetId(panelId, Tag.create('ul', ''))
  const loopId = TreeStore.addChildAndGetId(listId, Loop.createCollection('$var.matches', 'fruit', 'index'))
  const itemId = TreeStore.addChildAndGetId(loopId, Tag.create('li', ''))
  TreeStore.addChild(itemId, Text.createFormula('$var.fruit'))
  const conditionalId = TreeStore.addChildAndGetId(panelId, Conditional.create())
  const branch = child(conditionalId, 'if')
  if (branch.element.kind !== 'if') throw new Error('Expected the Conditional If branch.')
  TreeStore.updateElement(branch.id, { ...branch.element, condition: '$var.matches.length === 0' })
  const emptyId = TreeStore.addChildAndGetId(branch.id, Tag.create('p', ''))
  TreeStore.addChild(emptyId, Text.createLiteral('該当する果物がありません。'))

  const expanded = new Set([rootId, appsId, appId, declaresId, componentsId, mainId, elementsId, panelId, listId, conditionalId])
  const setExpansion = (node: TreeNode.Node): TreeNode.Node => ({
    ...node, isOpen: expanded.has(node.id), children: node.children.map(setExpansion),
  })
  TreeStore.rootNode.update(setExpansion)
  return { appId, inputId, loopId, ifId: branch.id }
}

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    default:
      throw new Error(`Unexpected Tauri command in the searchable list fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { populateSearchableList })
