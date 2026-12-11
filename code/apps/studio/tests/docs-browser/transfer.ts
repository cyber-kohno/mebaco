import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import Constant from '@system/model/declaration/constant'
import TreeNode from '@system/model/tree/tree-node'
import Style from '@system/model/view/style/style'
import Tag from '@system/model/view/tag'
import Text from '@system/model/view/text'
import DevelopProjectController from '@system/workspace/develop-project-controller'
import ReferenceGraphController from '@system/workspace/reference/reference-graph-controller'
import TreeStore from '@system/workspace/tree/state'
import TreeViewportController from '@system/workspace/tree/tree-viewport-controller'

const child = (parentId: number, kind: TreeNode.Node['element']['kind']) => {
  const result = TreeNode.findNode(get(TreeStore.rootNode), parentId)
    ?.children.find(({ element }) => element.kind === kind)
  if (result == null) throw new Error(`Expected ${kind} under node-${parentId}.`)
  return result
}

const populateSource = () => {
  const rootId = get(TreeStore.rootNode).id
  const common = child(rootId, 'common')
  const declarations = child(common.id, 'declares')
  const constant = Constant.create('pageTitle', { type: 'inferred' }, '"在庫サマリー"')
  TreeStore.addChild(child(declarations.id, 'constants').id, constant)
  const card = Style.create('card', [{
    type: 'declaration',
    property: 'padding',
    value: { type: 'literal', value: '16px' },
  }])
  TreeStore.addChild(child(declarations.id, 'styles').id, card)

  const summary = Component.create('SummaryCard')
  const summaryId = TreeStore.addChildAndGetId(child(declarations.id, 'components').id, summary)
  const sectionId = TreeStore.addChildAndGetId(child(summaryId, 'elements').id, Tag.create('section', '', [{
    referenceId: crypto.randomUUID(),
    styleId: card.styleId,
    arguments: [],
  }]))
  TreeStore.addChild(sectionId, Text.createFormula('$const.pageTitle'))

  const appId = TreeStore.addChildAndGetId(child(rootId, 'apps').id, App.create('main'))
  const components = child(child(appId, 'declares').id, 'components')
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(components.id, main)
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected an App Entry.')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })
  TreeStore.addChild(child(mainId, 'elements').id, {
    kind: 'component-use', componentId: summary.componentId, propBindings: [],
  })
}

const frameImportedTree = (kind: 'apps' | 'common') => {
  const root = get(TreeStore.rootNode)
  const subtree = child(root.id, kind)
  const openKinds = new Set(kind === 'apps'
    ? ['apps', 'app', 'declares', 'components', 'component', 'elements']
    : ['common', 'declares', 'constants', 'styles', 'components'])
  const frame = (node: TreeNode.Node): TreeNode.Node => ({
    ...node,
    isOpen: openKinds.has(node.element.kind),
    children: node.children.map(frame),
  })
  TreeStore.rootNode.update(frame)
  TreeViewportController.setViewRootNodeId(root, subtree.id)
  TreeStore.selectedNodeId.set(subtree.id)
  ReferenceGraphController.close()
}

const archives = new Map<string, Uint8Array>()
let archiveName = ''
mockIPC((command, args) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    case 'plugin:dialog|open':
    case 'plugin:dialog|save':
      if (archiveName) return archiveName
      break
    case 'plugin:fs|write_file':
      if (archiveName && args instanceof Uint8Array) {
        archives.set(archiveName, Uint8Array.from(args))
        return
      }
      break
    case 'plugin:fs|read_file': {
      const path = (args as { path: string }).path
      if (archives.has(path)) return archives.get(path)
      break
    }
  }
  throw new Error(`Unexpected Tauri request in the transfer fixture: ${command}`)
})

document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, {
  transferGuide: {
    populateSource,
    startDestination: DevelopProjectController.startEmpty,
    frameImportedTree,
    chooseArchive: (name: string) => { archiveName = name },
  },
})
