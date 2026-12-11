import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import ClientPackage from '@system/client/client-package'
import ClientPackageStore from '@system/client/client-package-store'
import App from '@system/model/app/app'
import Component from '@system/model/component/component'
import Launcher from '@system/model/project/launcher'
import TreeNode from '@system/model/tree/tree-node'
import Text from '@system/model/view/text'
import ReleasePackage from '@system/project/release/release-package'
import TreeStore from '@system/workspace/tree/state'

const child = (parentId: number, kind: TreeNode.Node['element']['kind']) => {
  const result = TreeNode.findNode(get(TreeStore.rootNode), parentId)
    ?.children.find(({ element }) => element.kind === kind)
  if (result == null) throw new Error(`Expected ${kind} under node-${parentId}.`)
  return result
}

const populateLaunchers = () => {
  const rootId = get(TreeStore.rootNode).id
  const apps = child(rootId, 'apps')
  const launchers = child(rootId, 'launchers')
  for (const [id, name] of [['inventory', '在庫一覧'], ['reports', '集計レポート']]) {
    const app = App.create(id)
    const appNodeId = TreeStore.addChildAndGetId(apps.id, app)
    const components = child(child(appNodeId, 'declares').id, 'components')
    const main = Component.create('Main')
    const mainId = TreeStore.addChildAndGetId(components.id, main)
    const entry = child(appNodeId, 'entry')
    if (entry.element.kind !== 'entry') throw new Error('Expected an App Entry.')
    TreeStore.updateElement(entry.id, { ...entry.element, componentId: main.componentId })
    TreeStore.addChild(child(mainId, 'elements').id, Text.createLiteral(name))
    TreeStore.addChild(launchers.id, { ...Launcher.create(), id, name, appId: app.appId })
  }
}

const installBundle = async () => {
  const root = get(TreeStore.rootNode)
  const bundle = child(child(root.id, 'release').id, 'bundles').children
    .find(({ element }) => element.kind === 'bundle' && element.id === 'desktop')?.element
  if (bundle?.kind !== 'bundle') throw new Error('The desktop Bundle is missing.')
  const result = await ReleasePackage.createArchive(root, bundle)
  if ('errors' in result) throw new Error(result.errors.join('\n'))
  const parsed = await ClientPackage.parse('desktop.mbcapp', result.bytes)
  const { installedPackage } = await ClientPackageStore.install(parsed)
  return installedPackage.manifest.bundle.launcherCount
}

mockIPC((command) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    default:
      throw new Error(`Unexpected Tauri command in the distribution fixture: ${command}`)
  }
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { distributionGuide: { populateLaunchers, installBundle } })
