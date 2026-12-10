import { get } from 'svelte/store'
import AssetImportCatalog from '@system/model/app/import/asset-import-catalog'
import McpUserEditGuard from '@system/mcp/mcp-user-edit-guard'
import TreeStore from '@system/workspace/tree/state'
import NativeDialogController from '../ui/native-dialog-controller'
import { planAppImport, prepareAppExport } from './app-transfer'
import AssetContent from './asset-content'
import { createExportArchive, exportFilter, readExportArchive, saveExportArchive } from './export-archive'
import ProjectFile from './project-file'

export const exportApp = async (appId: string) => {
  const { rootNode } = prepareAppExport(get(TreeStore.rootNode), appId)
  const assets = AssetImportCatalog.collect(rootNode).map(({ element }) => element)
  const zip = createExportArchive('app', { appId, rootNode })
  if (assets.length > 0) AssetContent.write(zip, assets, AssetContent.project())
  return await saveExportArchive(zip, 'Export App', appId) ? { appId } : null
}

export const importApp = async () => {
  McpUserEditGuard.assertAllowed()
  const destination = get(TreeStore.rootNode)
  const revision = get(TreeStore.revision)
  const path = await NativeDialogController.open({ title: 'Import App', multiple: false, filters: [exportFilter] })
  if (typeof path !== 'string') return null
  const { zip, data } = await readExportArchive(path, 'app')
  if (data == null || typeof data !== 'object' || !('appId' in data) || typeof data.appId !== 'string'
    || !('rootNode' in data) || !ProjectFile.isTreeNode(data.rootNode)) {
    throw new Error('Invalid App export data.')
  }
  const { appId, rootNode } = data
  const assertDestination = () => {
    if (destination !== get(TreeStore.rootNode) || revision !== get(TreeStore.revision)) {
      throw new Error('The current project changed during import. Run import app again.')
    }
  }
  assertDestination()
  const plan = await planAppImport(rootNode, destination, appId)
  const staged = await AssetContent.read(zip, AssetImportCatalog.collect(rootNode).map(({ element }) => element))
  assertDestination()
  TreeStore.transaction({ source: 'user', label: `Import App '${appId}'`, expectedRevision: revision }, () => {
    TreeStore.commitRootChange(plan.root)
    // Keep content by hash for Undo and Redo, and make it available before the tree is published.
    const project = AssetContent.project()
    for (const [hash, bytes] of staged) {
      if (!project.has(hash)) project.set(hash, bytes)
    }
  })
  return { appId, appCount: plan.appCount, dependencyCount: plan.dependencyCount, reusedDependencyCount: plan.reusedDependencyCount }
}
