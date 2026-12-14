import { emit } from '@tauri-apps/api/event'
import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import type TauriMcp from '@system/infra/tauri/mcp'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import TreeNode from '@system/model/tree/tree-node'
import Tag from '@system/model/view/tag'
import Text from '@system/model/view/text'
import { PRODUCT_INFO } from '@system/version'
import TreeStore from '@system/workspace/tree/state'
import TreeViewportController from '@system/workspace/tree/tree-viewport-controller'

const session = {
  sessionId: '11111111-1111-4111-8111-111111111111',
  endpoint: 'http://127.0.0.1:4310',
  pid: 1,
}
const overviewRequest = { id: 'guide-overview', method: 'getProjectOverview', params: {} }
let published = false
let overview: TauriMcp.BridgeResponse | undefined
let nextRequestId = 0
const pending = new Map<string, (response: TauriMcp.BridgeResponse) => void>()

const request = (method: string, params: unknown = {}) => new Promise<TauriMcp.BridgeResponse>((resolve, reject) => {
  const id = `homepage-${++nextRequestId}`
  const timeout = setTimeout(() => {
    pending.delete(id)
    reject(new Error(`No Studio reply for ${method}.`))
  }, 10000)
  pending.set(id, (response) => {
    clearTimeout(timeout)
    resolve(response)
  })
  void emit('mebaco://mcp/request', { id, method, params }).catch((error) => {
    clearTimeout(timeout)
    pending.delete(id)
    reject(error)
  })
})

const child = (parentId: number, kind: TreeNode.Node['element']['kind']) => {
  const result = TreeNode.findNode(get(TreeStore.rootNode), parentId)
    ?.children.find(({ element }) => element.kind === kind)
  if (result == null) throw new Error(`Expected ${kind} under node-${parentId}.`)
  return result
}

const prepareHomepageProject = () => {
  const apps = child(get(TreeStore.rootNode).id, 'apps')
  const appId = TreeStore.addChildAndGetId(apps.id, App.create('convert-demo'))
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
  const components = child(child(appId, 'declares').id, 'components')
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(components.id, main)
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })
  const elements = child(mainId, 'elements')
  TreeStore.addChild(elements.id, Tag.create('textarea', '入力欄'))
  const buttonId = TreeStore.addChildAndGetId(elements.id, Tag.create('button', ''))
  TreeStore.addChild(buttonId, Text.createLiteral('変換する'))
  return { elementsId: elements.id, buttonId }
}

const frameHomepageTree = (elementsId: number, buttonId: number, resultId: number) => {
  const expanded = new Set([elementsId, buttonId, resultId])
  const frame = (node: TreeNode.Node): TreeNode.Node => ({
    ...node,
    isOpen: expanded.has(node.id),
    children: node.children.map(frame),
  })
  TreeStore.rootNode.update(frame)
  TreeViewportController.setViewRootNodeId(get(TreeStore.rootNode), elementsId)
  TreeStore.selectedNodeId.set(resultId)
}

mockIPC((command, args) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
    case 'edit_history_create_checkpoint':
    case 'edit_history_commit_checkpoint':
    case 'mcp_update_session_dirty':
      return
    case 'mcp_start_session':
      published = true
      return session
    case 'mcp_probe_session':
      return { application: 'Mebaco Studio', status: 'ready' }
    case 'mcp_respond': {
      const { response } = args as { response: TauriMcp.BridgeResponse }
      if (response.id === overviewRequest.id) overview = response
      else {
        const resolve = pending.get(response.id)
        if (resolve == null) throw new Error('Unexpected bridge response.')
        pending.delete(response.id)
        resolve(response)
      }
      return
    }
    case 'mcp_diagnostics':
      return {
        sessionId: published ? session.sessionId : null,
        identity: PRODUCT_INFO,
        accepted: overview?.result != null ? 1 : 0,
        rejected: 0,
        history: [],
      } satisfies TauriMcp.Diagnostics
    default:
      throw new Error(`Unexpected Tauri command in the MCP guide fixture: ${command}`)
  }
}, { shouldMockEvents: true })

document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, {
  mcpGuide: {
    requestOverview: () => emit('mebaco://mcp/request', overviewRequest),
    getOverview: () => overview,
    request,
    prepareHomepageProject,
    frameHomepageTree,
  },
})
