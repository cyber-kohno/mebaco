import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import App from '@system/model/app/app'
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

const populateResourceExample = () => {
  const rootId = get(TreeStore.rootNode).id
  const appsId = child(rootId, 'apps').id
  const appId = TreeStore.addChildAndGetId(appsId, App.create('text-reader'))
  const importsId = child(appId, 'imports').id
  const resourceImportsId = child(importsId, 'resource-imports').id
  const declares = child(appId, 'declares')
  const main = Component.create('Main')
  const mainId = TreeStore.addChildAndGetId(child(declares.id, 'components').id, main)
  const entry = child(appId, 'entry')
  if (entry.element.kind !== 'entry') throw new Error('Expected the App Entry.')
  TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })

  const commonId = child(rootId, 'common').id
  const resourcesId = child(commonId, 'resources').id
  const styles = child(child(commonId, 'declares').id, 'styles')
  const style = Style.create('preview-text', [{
    type: 'declaration', property: 'font-size', value: { type: 'literal', value: '16px' },
  }])
  TreeStore.addChild(styles.id, style)
  const applyStyle = (): Tag.StyleApplication[] => [{
    referenceId: crypto.randomUUID(), styleId: style.styleId, arguments: [],
  }]

  const store = child(mainId, 'store')
  TreeStore.addChild(child(store.id, 'states').id, State.create({
    id: 'fileText', valueType: { type: 'string' }, nullable: false,
    initial: { type: 'literal', value: '未読み込み' },
  }))
  const elements = child(mainId, 'elements')
  const button = TreeStore.addChildAndGetId(elements.id, Tag.create('button', '', applyStyle(), [{
    type: 'event', name: 'click', preventDefault: false, stopPropagation: false,
    action: {
      type: 'script',
      source: `try {
  $state.fileText = await $resource.messageFile.read()
} catch {
  $state.fileText = 'ファイルを読み込めませんでした。'
}`,
    },
  }]))
  TreeStore.addChild(button, Text.createLiteral('読み込む'))
  const paragraph = TreeStore.addChildAndGetId(elements.id, Tag.create('p', '', applyStyle()))
  TreeStore.addChild(paragraph, Text.createFormula('$state.fileText'))

  const debugId = child(rootId, 'debug').id
  const configurationsId = child(debugId, 'debug-configurations').id
  const configurationId = child(configurationsId, 'debug-configuration').id
  const bindingsId = child(configurationId, 'debug-resource-bindings').id
  const expanded = new Set([rootId, appsId, appId, importsId, commonId, resourcesId, debugId, configurationsId, configurationId])
  const setExpansion = (node: TreeNode.Node): TreeNode.Node => ({
    ...node,
    isOpen: expanded.has(node.id),
    children: node.children.map(setExpansion),
  })
  TreeStore.rootNode.update(setExpansion)
  return { appId, resourcesId, resourceImportsId, bindingsId }
}

type ResourceRegistration = { resourceId: string; path: string; kind: string; access: string }
const sessions = new Map<string, ResourceRegistration>()
const guideWindow = window as Window & {
  checkGuideText: (path: string) => Promise<{ status: 'valid' | 'expected-file' }>
  readGuideText: (path: string) => Promise<string>
}
mockIPC((command, args) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    case 'resource_validate_path': {
      const { path, expectedKind } = (args as { request: { path: string; expectedKind: string } }).request
      if (expectedKind !== 'file') throw new Error('Expected a file path validation.')
      return guideWindow.checkGuideText(path)
    }
    case 'resource_create_session': {
      const { sessionId, resources } = (args as { request: { sessionId: string; resources: ResourceRegistration[] } }).request
      const [resource] = resources
      if (resources.length !== 1 || resource.kind !== 'text' || resource.access !== 'read' || !resource.path) {
        throw new Error('Expected one bound, read-only Text Resource.')
      }
      sessions.set(sessionId, resource)
      return
    }
    case 'resource_read_text': {
      const { sessionId, resourceId } = (args as { request: { sessionId: string; resourceId: string } }).request
      const resource = sessions.get(sessionId)
      if (resource == null || resource.resourceId !== resourceId) throw new Error('Unknown Text Resource.')
      return guideWindow.readGuideText(resource.path)
    }
    case 'resource_dispose_session': {
      const { sessionId } = (args as { request: { sessionId: string } }).request
      sessions.delete(sessionId)
      return
    }
    default:
      throw new Error(`Unexpected Tauri command in the Resource fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { populateResourceExample })
