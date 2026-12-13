import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
import Block from '@system/model/block/block'
import Component from '@system/model/component/component'
import Case from '@system/model/directive/case'
import Conditional from '@system/model/directive/conditional'
import ControlConditional from '@system/model/directive/control-conditional'
import ControlSwitch from '@system/model/directive/control-switch'
import DefaultDirective from '@system/model/directive/default'
import ElseDirective from '@system/model/directive/else'
import ElseIfDirective from '@system/model/directive/else-if'
import Switch from '@system/model/directive/switch'
import SwitchValueType from '@system/model/directive/switch-value-type'
import FunctionDefinition from '@system/model/function/function-definition'
import FunctionReturn from '@system/model/function/function-return'
import PromiseModel from '@system/model/promise/promise'
import PromiseCatch from '@system/model/promise/promise-catch'
import TreeNode from '@system/model/tree/tree-node'
import SignatureDefinition from '@system/model/type-system/signature/signature-definition'
import TypeExpression from '@system/model/type-system/type-expression'
import ValueTypeDefinition from '@system/model/type-system/value-type-definition'
import Action from '@system/model/variable/action'
import State from '@system/model/variable/state'
import Style from '@system/model/view/style/style'
import Tag from '@system/model/view/tag'
import Text from '@system/model/view/text'
import TreeStore from '@system/workspace/tree/state'
import TreeViewportController from '@system/workspace/tree/tree-viewport-controller'

const child = (parentId: number, kind: TreeNode.Node['element']['kind']) => {
  const found = TreeNode.findNode(get(TreeStore.rootNode), parentId)?.children.find(({ element }) => element.kind === kind)
  if (found == null) throw new Error(`Expected ${kind} under node-${parentId}.`)
  return found
}

const populateControlStructures = () => {
  const rootId = get(TreeStore.rootNode).id
  const appsId = child(rootId, 'apps').id
  const appId = TreeStore.addChildAndGetId(appsId, App.create('order-controls'))
  const declaresId = child(appId, 'declares').id
  const functionsId = child(declaresId, 'functions').id
  const componentsId = child(declaresId, 'components').id
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(componentsId, main)
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

  const statesId = child(child(mainId, 'store').id, 'states').id
  for (const [id, type, value] of [
    ['stock', 'number', '2'], ['delivery', 'string', 'pickup'],
  ] as const) {
    TreeStore.addChild(statesId, State.create({
      id, valueType: { type }, nullable: false, initial: { type: 'literal', value },
    }))
  }
  const appStatesId = child(child(appId, 'store').id, 'states').id
  TreeStore.addChild(appStatesId, State.create({
    id: 'estimateMessage', valueType: { type: 'string' }, nullable: false, initial: { type: 'literal', value: '未取得' },
  }))

  const commonDeclares = child(child(rootId, 'common').id, 'declares')
  const style = Style.create('order-screen', [
    { type: 'declaration', property: 'font-size', value: { type: 'literal', value: '16px' } },
    { type: 'declaration', property: 'padding', value: { type: 'literal', value: '16px' } },
  ])
  TreeStore.addChild(child(commonDeclares.id, 'styles').id, style)
  const panelId = TreeStore.addChildAndGetId(child(mainId, 'elements').id, Tag.create('div', '', [{
    referenceId: crypto.randomUUID(), styleId: style.styleId, arguments: [],
  }]))
  const addText = (parentId: number, content: Text.Element) => {
    const paragraphId = TreeStore.addChildAndGetId(parentId, Tag.create('p', ''))
    return TreeStore.addChildAndGetId(paragraphId, content)
  }
  const conditionalId = TreeStore.addChildAndGetId(panelId, Conditional.create())
  const first = child(conditionalId, 'if')
  if (first.element.kind !== 'if') throw new Error('Expected the first stock branch.')
  TreeStore.updateElement(first.id, { ...first.element, condition: '$state.stock === 0' })
  const lowId = TreeStore.addChildAndGetId(conditionalId, ElseIfDirective.create('$state.stock <= 3'))
  const availableId = TreeStore.addChildAndGetId(conditionalId, ElseDirective.create())
  addText(first.id, Text.createLiteral('在庫切れ'))
  addText(lowId, Text.createLiteral('残りわずか'))
  addText(availableId, Text.createLiteral('在庫あり'))

  const switchId = TreeStore.addChildAndGetId(panelId, Switch.create(SwitchValueType.createPrimitive('string'), '$state.delivery'))
  const pickupId = TreeStore.addChildAndGetId(switchId, Case.create({ type: 'string', value: 'pickup' }))
  const courierId = TreeStore.addChildAndGetId(switchId, Case.create({ type: 'string', value: 'courier' }))
  const defaultId = TreeStore.addChildAndGetId(switchId, DefaultDirective.create())
  addText(pickupId, Text.createLiteral('店頭で受け取る'))
  addText(courierId, Text.createLiteral('配送先住所を入力してください'))
  addText(defaultId, Text.createLiteral('受け取り方法を選択してください'))

  const number = TypeExpression.createPrimitive('number')
  const string = TypeExpression.createPrimitive('string')
  const boolean = TypeExpression.createPrimitive('boolean')
  const feeId = TreeStore.addChildAndGetId(functionsId, FunctionDefinition.createInline('deliveryFee', SignatureDefinition.create(false, [
    SignatureDefinition.createParameter('amount', number),
    SignatureDefinition.createParameter('method', string),
  ], ValueTypeDefinition.create(number, false))))
  const feeProcedureId = child(feeId, 'function-procedure').id
  const blockId = TreeStore.addChildAndGetId(feeProcedureId, Block.create('送料無料の判定'))
  const controlIfId = TreeStore.addChildAndGetId(blockId, ControlConditional.create())
  const free = child(controlIfId, 'if')
  if (free.element.kind !== 'if') throw new Error('Expected the free-delivery branch.')
  TreeStore.updateElement(free.id, { ...free.element, condition: "$args.amount >= 5000 && $args.method === 'courier'" })
  const returnId = TreeStore.addChildAndGetId(free.id, FunctionReturn.create('0'))
  const controlSwitchId = TreeStore.addChildAndGetId(feeProcedureId, ControlSwitch.create(SwitchValueType.createPrimitive('string'), '$args.method'))
  for (const [method, fee] of [['pickup', '0'], ['courier', '500']] as const) {
    const caseId = TreeStore.addChildAndGetId(controlSwitchId, Case.create({ type: 'string', value: method }))
    TreeStore.addChild(caseId, FunctionReturn.create(fee))
  }
  const fallbackId = TreeStore.addChildAndGetId(controlSwitchId, DefaultDirective.create())
  TreeStore.addChild(fallbackId, FunctionReturn.create('-1'))
  addText(panelId, Text.createFormula("'送料: ' + $fn.deliveryFee(3000, 'courier') + '円'"))
  addText(panelId, Text.createFormula("'送料無料の例: ' + $fn.deliveryFee(6000, 'courier') + '円'"))
  addText(panelId, Text.createFormula("'未対応の例: ' + $fn.deliveryFee(3000, 'other')"))

  const loadId = TreeStore.addChildAndGetId(functionsId, FunctionDefinition.createInline('loadEstimate', SignatureDefinition.create(false, [
    SignatureDefinition.createParameter('fail', boolean),
  ])))
  const loadProcedureId = child(loadId, 'function-procedure').id
  const estimateSource = [
    '$args.fail',
    "  ? Promise.reject(new Error('見積もりを取得できませんでした'))",
    "  : Promise.resolve('出荷予定: 金曜日')",
  ].join('\n')
  const promiseId = TreeStore.addChildAndGetId(loadProcedureId, PromiseModel.create('estimate', ValueTypeDefinition.create(string, false),
    estimateSource))
  const thenId = child(promiseId, 'promise-then').id
  const thenActionId = TreeStore.addChildAndGetId(thenId, Action.create('出荷予定を表示', '$state.estimateMessage = $var.estimate;'))
  const catchId = TreeStore.addChildAndGetId(promiseId, PromiseCatch.create('error'))
  TreeStore.addChild(catchId, Action.create('失敗の理由を表示',
    "$state.estimateMessage = $var.error instanceof Error ? $var.error.message : '見積もりを取得できませんでした';"))

  const addButton = (caption: string, source: string) => {
    const buttonId = TreeStore.addChildAndGetId(panelId, Tag.create('button', '', [], [{
      type: 'event', name: 'click', preventDefault: false, stopPropagation: false, action: { type: 'script', source },
    }]))
    TreeStore.addChild(buttonId, Text.createLiteral(caption))
  }
  addButton('在庫を0にする', '$state.stock = 0;')
  addButton('在庫を10にする', '$state.stock = 10;')
  addButton('配送に切り替える', "$state.delivery = 'courier';")
  addButton('受け取り方法を未選択にする', "$state.delivery = '';")
  addButton('出荷予定を取得する', '$fn.loadEstimate(false);')
  addButton('取得失敗を試す', '$fn.loadEstimate(true);')
  addText(panelId, Text.createFormula('$state.estimateMessage'))

  const expand = (node: TreeNode.Node): TreeNode.Node => ({
    ...node, isOpen: true, children: node.children.map(expand),
  })
  TreeStore.rootNode.update(expand)
  return { appId, conditionalId, ifId: first.id, lowId, switchId, pickupId, feeId, blockId, freeId: free.id, returnId,
    controlSwitchId, loadId, promiseId, thenActionId, catchId }
}

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    default:
      throw new Error(`Unexpected Tauri command in the control structures fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, {
  populateControlStructures,
  focusControlStructure: (nodeId: number | null) => TreeViewportController.setViewRootNodeId(get(TreeStore.rootNode), nodeId),
})
