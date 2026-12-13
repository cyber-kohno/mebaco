import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
import LaunchArgument from '@system/model/app/launch-argument'
import Component from '@system/model/component/component'
import TreeNode from '@system/model/tree/tree-node'
import State from '@system/model/variable/state'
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

const populateTransitionExample = () => {
  const rootId = get(TreeStore.rootNode).id
  const appsId = child(rootId, 'apps').id
  const common = child(rootId, 'common')
  const styles = child(child(common.id, 'declares').id, 'styles')
  const style = Style.create('transition-screen', [
    { type: 'declaration', property: 'font-size', value: { type: 'literal', value: '16px' } },
    { type: 'declaration', property: 'padding', value: { type: 'literal', value: '20px' } },
  ])
  TreeStore.addChild(styles.id, style)

  const openIds = new Set([rootId, appsId])
  const addScreen = (id: string, heading: string, tagName: Tag.TagName, text: string) => {
    const appId = TreeStore.addChildAndGetId(appsId, App.create(id))
    const declaresId = child(appId, 'declares').id
    const componentsId = child(declaresId, 'components').id
    const main = Component.create('Main')
    const mainId = TreeStore.addChildAndGetId(componentsId, main)
    const entry = child(appId, 'entry')
    if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
    TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

    const elementsId = child(mainId, 'elements').id
    const screenId = TreeStore.addChildAndGetId(elementsId, Tag.create('div', '', [{
      referenceId: crypto.randomUUID(), styleId: style.styleId, arguments: [],
    }]))
    const headingId = TreeStore.addChildAndGetId(screenId, Tag.create('h1', ''))
    TreeStore.addChild(headingId, Text.createLiteral(heading))
    const contentId = TreeStore.addChildAndGetId(screenId, Tag.create(tagName, ''))
    TreeStore.addChild(contentId, Text.createLiteral(text))
    if (id === 'home') {
      for (const expanded of [appId, declaresId, componentsId, mainId, elementsId, screenId]) openIds.add(expanded)
    }
    return { appId, contentId }
  }

  const home = addScreen('home', 'ホーム', 'button', '設定を開く')
  const settings = addScreen('settings', '設定', 'p', 'ここはSettings Appの画面です。')
  const importsId = child(home.appId, 'imports').id
  openIds.add(importsId)
  const transitionsId = child(importsId, 'transitions').id
  const expand = (node: TreeNode.Node): TreeNode.Node => ({
    ...node, isOpen: openIds.has(node.id), children: node.children.map(expand),
  })
  TreeStore.rootNode.update(expand)
  return { homeId: home.appId, buttonId: home.contentId, settingsId: settings.appId,
    settingsContentId: settings.contentId, transitionsId }
}

const populateValuesAndActions = () => {
  const setup = populateTransitionExample()
  const home = TreeNode.findNode(get(TreeStore.rootNode), setup.homeId)
  if (home == null) throw new Error('Expected the Home App.')
  const store = child(home.id, 'store')
  const states = child(store.id, 'states')
  const effects = child(store.id, 'effects')
  for (const [id, value] of [['category', 'books'], ['query', '初期入力']] as const) {
    TreeStore.addChild(states.id, State.create({
      id, valueType: { type: 'string' }, nullable: false, initial: { type: 'literal', value },
    }))
  }
  const declares = child(home.id, 'declares')
  const functions = child(declares.id, 'functions')
  const main = child(child(declares.id, 'components').id, 'component')
  const local = child(main.id, 'store')
  TreeStore.addChild(child(local.id, 'states').id, State.create({
    id: 'isOpen', valueType: { type: 'boolean' }, nullable: false, initial: { type: 'default' },
  }))

  const screen = child(child(main.id, 'elements').id, 'tag')
  const click = (code: string): Tag.EventHandler => ({
    type: 'event', name: 'click', preventDefault: false, stopPropagation: false, action: { type: 'script', source: code },
  })
  const addButton = (text: string, action: string) => {
    const id = TreeStore.addChildAndGetId(screen.id, Tag.create('button', '', [], [click(action)]))
    TreeStore.addChild(id, Text.createLiteral(text))
  }
  addButton('文房具に切り替える', "$state.category = 'stationery';")
  addButton('詳細を切り替える', '$state.isOpen = !$state.isOpen;')
  const detail = TreeStore.addChildAndGetId(screen.id, Tag.create('p', ''))
  TreeStore.addChild(detail, Text.createFormula("$state.isOpen ? '詳細: 開く' : '詳細: 閉じる'"))
  TreeStore.addChild(screen.id, Tag.create('input', '', [], [
    { type: 'attribute', name: 'aria-label', value: { type: 'literal', value: '検索キーワード' } },
    { type: 'attribute', name: 'value', value: { type: 'formula', source: '$state.query' } },
    {
      type: 'event', name: 'input', preventDefault: false, stopPropagation: false,
      action: { type: 'script', source: '$state.query = $event.target.value;' },
    },
  ]))
  const summary = TreeStore.addChildAndGetId(screen.id, Tag.create('p', ''))
  TreeStore.addChild(summary, Text.createFormula("'検索条件: ' + $var.normalizedQuery"))
  TreeStore.updateElement(setup.buttonId, Tag.create('button', '', [], [click('$fn.openSettings();')]))

  const launch = child(setup.settingsId, 'launch-options')
  TreeStore.addChild(child(launch.id, 'launch-arguments').id, LaunchArgument.create('section'))
  TreeStore.updateElement(child(setup.settingsContentId, 'text').id, Text.createFormula("'表示セクション: ' + $launch.section"))

  return { ...setup, storeId: store.id, statesId: states.id, effectsId: effects.id, localId: local.id,
    localStatesId: child(local.id, 'states').id, functionsId: functions.id, retentionId: child(main.id, 'retention').id }
}

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    default:
      throw new Error(`Unexpected Tauri command in the App transition fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { populateTransitionExample, populateValuesAndActions })
