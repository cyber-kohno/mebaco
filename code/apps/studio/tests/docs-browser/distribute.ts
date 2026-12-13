import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import { get } from 'svelte/store'
import JSZip from 'jszip'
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
import ProjectFile from '@system/project/project-file'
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

const projectPath = 'C:\\MebacoDocs\\distribution.mbc'
const packagePath = 'C:\\MebacoDocs\\desktop.mbcapp'
const savedFiles = new Map<string, Uint8Array>()
let saveTarget: string | undefined

const installBundle = async () => {
  const project = savedFiles.get(projectPath)
  const archive = savedFiles.get(packagePath)
  if (project == null || archive == null) throw new Error('Save the Project and release desktop before installing.')
  const { projectJson } = await ProjectFile.readProject(await JSZip.loadAsync(project))
  const bundles = projectJson.rootNode.children.find(({ element }) => element.kind === 'release')?.children
    .find(({ element }) => element.kind === 'bundles')
  const bundle = bundles?.children
    .find(({ element }) => element.kind === 'bundle' && element.id === 'desktop')?.element
  if (bundle?.kind !== 'bundle' || bundle.revision == null) throw new Error('The saved Bundle revision is missing.')
  const parsed = await ClientPackage.parse('desktop.mbcapp', archive)
  const { installedPackage } = await ClientPackageStore.install(parsed)
  const { generation, contentHash, builtAt, launcherCount } = installedPackage.manifest.bundle
  return { savedRevision: bundle.revision, packagedRevision: { generation, contentHash, builtAt }, launcherCount }
}

mockIPC((command, args) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'edit_history_record':
      return
    case 'plugin:dialog|save': {
      const extension = (args as { options: { filters?: { extensions: string[] }[] } }).options.filters?.[0]?.extensions[0]
      if (extension === 'mbc') saveTarget = projectPath
      else if (extension === 'mbcapp') saveTarget = packagePath
      else break
      return saveTarget
    }
    case 'plugin:fs|write_file':
      if (saveTarget != null && args instanceof Uint8Array) {
        savedFiles.set(saveTarget, Uint8Array.from(args))
        saveTarget = undefined
        return
      }
      break
  }
  throw new Error(`Unexpected Tauri command in the distribution fixture: ${command}`)
})
document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, { distributionGuide: { populateLaunchers, installBundle } })
