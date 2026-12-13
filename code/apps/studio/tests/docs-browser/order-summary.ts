import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import Conditional from '@system/model/directive/conditional'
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

const subtotal = '$state.quantity * $state.unitPrice'
const subtotalText = (expression: string) => Text.createFormula(`'小計: ' + String(${expression}) + '円'`)

const populateOrderSummary = () => {
  const rootId = get(TreeStore.rootNode).id
  const apps = child(rootId, 'apps')
  const appId = TreeStore.addChildAndGetId(apps.id, App.create('order-summary'))
  const declares = child(appId, 'declares')
  const components = child(declares.id, 'components')
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(components.id, main)
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

  const states = child(child(mainId, 'store').id, 'states')
  for (const [id, value] of [['quantity', 2], ['unitPrice', 3000]] as const) {
    TreeStore.addChild(states.id, State.create({
      id, valueType: { type: 'number' }, nullable: false, initial: { type: 'literal', value: String(value) },
    }))
  }

  const common = child(rootId, 'common')
  const styles = child(child(common.id, 'declares').id, 'styles')
  const style = Style.create('order-page', [{
    type: 'declaration', property: 'font-size', value: { type: 'literal', value: '16px' },
  }])
  TreeStore.addChild(styles.id, style)
  const elements = child(mainId, 'elements')
  const outerId = TreeStore.addChildAndGetId(elements.id, Tag.create('div', '', [{
    referenceId: crypto.randomUUID(), styleId: style.styleId, arguments: [],
  }]))
  const orderId = TreeStore.addChildAndGetId(outerId, Tag.create('div', '注文欄'))
  const headingId = TreeStore.addChildAndGetId(orderId, Tag.create('h2', ''))
  const headingTextId = TreeStore.addChildAndGetId(headingId, Text.createLiteral('ご注文内容'))
  const paragraphId = TreeStore.addChildAndGetId(orderId, Tag.create('p', ''))
  const subtotalTextId = TreeStore.addChildAndGetId(paragraphId, subtotalText(subtotal))
  const conditionalId = TreeStore.addChildAndGetId(orderId, Conditional.create())
  const branch = child(conditionalId, 'if')
  if (branch.element.kind !== 'if') throw new Error('Expected the Conditional If branch.')
  TreeStore.updateElement(branch.id, { ...branch.element, condition: `${subtotal} >= 5000` })
  const noticeId = TreeStore.addChildAndGetId(branch.id, Tag.create('p', ''))
  TreeStore.addChild(noticeId, Text.createLiteral('送料無料'))

  const expanded = new Set([
    rootId, apps.id, appId, declares.id, components.id, mainId, elements.id, outerId, orderId, headingId, paragraphId,
  ])
  const expand = (node: TreeNode.Node): TreeNode.Node => ({
    ...node, isOpen: expanded.has(node.id), children: node.children.map(expand),
  })
  TreeStore.rootNode.update(expand)
  return { elementsId: elements.id, outerId, orderId, headingId, headingTextId, paragraphId, subtotalTextId, conditionalId, ifId: branch.id }
}

const applyOrderSubtotal = ({ orderId, subtotalTextId, ifId }: { orderId: number; subtotalTextId: number; ifId: number }) => {
  const branch = TreeNode.findNode(get(TreeStore.rootNode), ifId)
  if (branch?.element.kind !== 'if') throw new Error('Expected the Conditional If branch.')
  TreeStore.addChild(child(orderId, 'retention').id, Variable.create('subtotal', 'const', { type: 'inferred' }, subtotal))
  TreeStore.updateElement(subtotalTextId, subtotalText('$var.subtotal'))
  TreeStore.updateElement(ifId, { ...branch.element, condition: '$var.subtotal >= 5000' })
}

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    default:
      throw new Error(`Unexpected Tauri command in the order summary fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { populateOrderSummary, applyOrderSubtotal })
