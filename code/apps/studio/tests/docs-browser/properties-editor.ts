import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import type TreeNode from '@system/model/tree/tree-node'
import TreeStore from '@system/workspace/tree/state'
import TreeViewportController from '@system/workspace/tree/tree-viewport-controller'
import ReferenceGraphController from '@system/workspace/reference/reference-graph-controller'

const projectFile = 'properties-editor.mbc'
let projectBytes: number[] = []
mockIPC((command, args) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
      return
    case 'plugin:dialog|open':
      return projectFile
    case 'plugin:fs|read_file':
      if ((args as { path?: string })?.path === projectFile && projectBytes.length) return projectBytes
      break
  }
  throw new Error(`Unexpected Tauri request in the Properties Editor fixture: ${command}`)
})

const child = (node: TreeNode.Node, kind: TreeNode.Node['element']['kind']) => {
  const result = node.children.find(({ element }) => element.kind === kind)
  if (result == null) throw new Error(`Expected ${kind} under ${node.element.kind}.`)
  return result
}

const frameDevelopmentTree = () => {
  const root = get(TreeStore.rootNode)
  const app = child(child(root, 'apps'), 'app')
  const main = child(child(child(app, 'declares'), 'components'), 'component')
  const store = child(main, 'store')
  const states = child(store, 'states')
  const elements = child(main, 'elements')
  const layout = child(elements, 'tag')
  const [, workspace] = layout.children
  const expanded = new Set([
    main.id, store.id, states.id, elements.id, layout.id, workspace.id,
  ])
  const setExpansion = (node: TreeNode.Node): TreeNode.Node => ({
    ...node,
    isOpen: expanded.has(node.id),
    children: node.children.map(setExpansion),
  })
  TreeStore.rootNode.update(setExpansion)
  TreeViewportController.setViewRootNodeId(root, main.id)
  TreeStore.selectedNodeId.set(main.id)
  ReferenceGraphController.close()
  return main.id
}

document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, {
  setProjectBytes: (bytes: number[]) => { projectBytes = bytes },
  frameDevelopmentTree,
})
