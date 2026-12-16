import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import ProjectFile from '@system/project/project-file'
import TreeStore from '@system/workspace/tree/state'
import TreeNode from '@system/model/tree/tree-node'
import TreeNavigationController from '@system/workspace/tree/tree-navigation-controller'
import TreeViewportController from '@system/workspace/tree/tree-viewport-controller'
import ReferenceGraphController from '@system/workspace/reference/reference-graph-controller'
import { buildTodoBoard } from '../../../homepage/demos/todo-board/build-project'

let projectBytes: number[] = []
mockIPC((command, args) => {
  switch (command) {
    case 'client_get_startup_launch_request': return null
    case 'edit_history_clear':
    case 'edit_history_record': return
    case 'plugin:dialog|open': return 'todo-board.mbc'
    case 'plugin:fs|read_file':
      if ((args as { path?: string })?.path === 'todo-board.mbc' && projectBytes.length) return projectBytes
      break
  }
  throw new Error(`Unexpected Todo Board IPC: ${command}`)
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, {
  buildTodoBoard,
  getTodoProject: () => ({ manifest: ProjectFile.createManifest('mebaco'), project: { rootNode: get(TreeStore.rootNode) } }),
  setProjectBytes: (bytes: number[]) => { projectBytes = bytes },
  expandTodoBoard: (mainId: number) => {
    const root = get(TreeStore.rootNode)
    const main = TreeNode.findNode(root, mainId)
    if (!main) throw new Error('Missing TodoBoard')
    const expanded = new Set([mainId])
    const elements = main.children.find((node) => node.element.kind === 'elements')
    if (!elements) throw new Error('Missing Elements')
    expanded.add(elements.id)
    const expand = (node: TreeNode.Node, depth: number) => {
      if (depth === 0) return
      expanded.add(node.id)
      node.children.forEach((child) => expand(child, depth - 1))
    }
    elements.children.forEach((node) => expand(node, 3))
    const frame = (node: TreeNode.Node): TreeNode.Node => ({
      ...node, isOpen: expanded.has(node.id), children: node.children.map(frame),
    })
    TreeStore.rootNode.update(frame)
    TreeNavigationController.jumpToNode(mainId)
    TreeViewportController.setViewRootNodeId(get(TreeStore.rootNode), mainId)
    ReferenceGraphController.close()
  },
  frameTodoBoard: () => {
    const root = get(TreeStore.rootNode)
    const find = (node: TreeNode.Node, kind: TreeNode.Node['element']['kind'], id?: string): TreeNode.Node | undefined => {
      if (node.element.kind === kind && (id == null || ('id' in node.element && node.element.id === id))) return node
      return node.children.map((child) => find(child, kind, id)).find(Boolean)
    }
    const main = find(root, 'component', 'TodoBoard')
    const row = find(root, 'component', 'TaskRow')
    if (!main || !row) throw new Error('Missing Todo components')
    const elements = main.children.find((node) => node.element.kind === 'elements')!
    const page = elements.children[0]
    const expanded = new Set((TreeNode.findPath(root, main.id) ?? []).map((node) => node.id))
    expanded.add(main.id)
    expanded.add(elements.id)
    const frame = (node: TreeNode.Node): TreeNode.Node => ({
      ...node, isOpen: expanded.has(node.id), children: node.children.map(frame),
    })
    TreeStore.rootNode.update(frame)
    TreeNavigationController.jumpToNode(main.id)
    ReferenceGraphController.close()
    return { mainId: main.id, paragraphId: page.id, rowId: row.id }
  },
})
