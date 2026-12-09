import { get } from 'svelte/store'
import JSZip from 'jszip'
import TreeStore from '@system/workspace/tree/state'
import TreeNode from '@system/model/tree/tree-node'
import { API_GEN, APP_VERSION, SCHEMA_GEN } from '../version'
import { ToastController } from '@system/ui/feedback/toast'
import { ConfirmDialogController } from '@system/ui/feedback/confirm'
import { translate } from '@system/application/localization'
import ProjectSession from './project-session-store'
import { ExpressionVerificationStore } from '@system/workspace/validation/state'
import { migrateProjectTree } from './project-migrations'
import NativeDialogController from '../ui/native-dialog-controller'
import TauriFileSystem from '../infra/tauri/filesystem'
import { ProjectTreeFactory } from '@system/project/tree-factory'
import McpUserEditGuard from '@system/mcp/mcp-user-edit-guard'
import AssetImportCatalog from '@system/model/app/import/asset-import-catalog'
import AssetContent from './asset-content'
import { getDialogDefaultPath, rememberDialogFolder } from './project-dialog-folders'

namespace ProjectFile {
  export type SaveResult =
    | { status: 'saved'; mode: 'overwrite' | 'new'; fileName: string | null }
    | { status: 'cancelled' }
    | { status: 'unchanged' }

  type ProjectFormat = 'mebaco' | 'mebaco-common-declare'

  type Manifest<Format extends ProjectFormat = ProjectFormat> = {
    format: Format
    appVersion: string
    schemaGen: number
    apiGen: number
  }

  type ProjectJson = {
    rootNode: TreeNode.Node
  }

  const projectFilters = [{ name: 'Mebaco project', extensions: ['mbc'] }]

  export const createManifest = <Format extends ProjectFormat>(format: Format): Manifest<Format> => ({
    format,
    appVersion: APP_VERSION,
    schemaGen: SCHEMA_GEN,
    apiGen: API_GEN,
  })

  const ensureMbcExtension = (filePath: string): string => (
    filePath.toLowerCase().endsWith('.mbc') ? filePath : `${filePath}.mbc`
  )

  export const isTreeNode = (value: unknown): value is TreeNode.Node => {
    if (value == null || typeof value !== 'object') return false

    const node = value as Partial<TreeNode.Node>
    return (
      typeof node.id === 'number'
      && typeof node.isOpen === 'boolean'
      && node.element != null
      && typeof node.element === 'object'
      && typeof (node.element as { kind?: unknown }).kind === 'string'
      && Array.isArray(node.children)
      && node.children.every(isTreeNode)
    )
  }

  export const parseManifest = <Format extends ProjectFormat>(source: string, format: Format): Manifest<Format> => {
    const manifest = JSON.parse(source) as Partial<Manifest> | null
    if (
      manifest?.format !== format
      || typeof manifest.schemaGen !== 'number'
      || !Number.isSafeInteger(manifest.schemaGen)
      || manifest.schemaGen < 1
      || typeof manifest.apiGen !== 'number'
      || !Number.isSafeInteger(manifest.apiGen)
      || manifest.apiGen < 1
    ) {
      throw new Error(translate('project.migration.invalidManifest'))
    }

    return {
      ...manifest,
      format,
      appVersion: String(manifest.appVersion ?? ''),
      schemaGen: manifest.schemaGen,
      apiGen: manifest.apiGen,
    }
  }

  export const assertCompatible = (manifest: Manifest) => {
    if (manifest.schemaGen > SCHEMA_GEN) {
      throw new Error(translate('project.migration.future', { from: manifest.schemaGen, to: SCHEMA_GEN }))
    }
    if (manifest.apiGen !== API_GEN) {
      throw new Error(translate('project.migration.incompatibleApi', { from: manifest.apiGen, to: API_GEN }))
    }
  }

  export const readArchive = async (path: string) => JSZip.loadAsync(await TauriFileSystem.readBinaryFile(path))

  export const readProject = async (zip: JSZip) => {
    const manifestFile = zip.file('manifest.json')
    const projectFile = zip.file('project.json')
    if (manifestFile == null || projectFile == null) {
      throw new Error('Mebaco file is missing required entries.')
    }
    const manifest = parseManifest(await manifestFile.async('string'), 'mebaco')
    assertCompatible(manifest)
    return { manifest, projectJson: parseProjectJson(await projectFile.async('string')) }
  }

  const parseProjectJson = (source: string): ProjectJson => {
    const projectJson = JSON.parse(source) as Partial<ProjectJson> | null
    const rootNode = projectJson?.rootNode
    if (!isTreeNode(rootNode) || rootNode.element.kind !== 'project') {
      throw new Error('Invalid project data.')
    }
    return { ...projectJson, rootNode }
  }

  const migrateAndSave = async (
    zip: JSZip,
    manifest: Manifest,
    projectJson: ProjectJson,
    sourcePath: string,
  ): Promise<void> => {
    const confirmed = await ConfirmDialogController.open({
      title: translate('project.migration.title'),
      message: translate('project.migration.message', { from: manifest.schemaGen, to: SCHEMA_GEN }),
      choices: [{ label: translate('project.migration.action'), role: 'proceed' }],
    })
    if (!confirmed || !McpUserEditGuard.allows()) return

    migrateProjectTree(projectJson.rootNode, manifest.schemaGen, SCHEMA_GEN)
    zip.file('manifest.json', JSON.stringify({ ...manifest, ...createManifest('mebaco') }, null, 2))
    zip.file('project.json', JSON.stringify(projectJson, null, 2))
    const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })

    const destination = await NativeDialogController.save({
      title: translate('project.migration.saveTitle'),
      defaultPath: `${sourcePath.replace(/\.mbc$/i, '')}-gen${SCHEMA_GEN}.mbc`,
      filters: projectFilters,
    })
    if (destination == null || !McpUserEditGuard.allows()) return
    if (destination !== ensureMbcExtension(destination)) {
      throw new Error(translate('project.migration.extensionRequired'))
    }
    try {
      // An exclusive create protects the source even if selected through a path alias.
      await TauriFileSystem.writeNewBinaryFile(destination, bytes)
    } catch (error) {
      throw new Error(`${translate('project.migration.saveFailed')} ${String(error)}`)
    }
    rememberDialogFolder('project', destination)
    ToastController.show(translate('project.migration.saved'), { tone: 'success' })
  }

  const writeProject = async (selectedPath: string) => {
    const targetPath = ensureMbcExtension(selectedPath)
    const rootNode = get(TreeStore.rootNode)
    const zip = new JSZip()
    zip.file('manifest.json', JSON.stringify(createManifest('mebaco'), null, 2))
    zip.file('project.json', JSON.stringify({ rootNode } satisfies ProjectJson, null, 2))
    AssetContent.write(zip, AssetImportCatalog.collect(rootNode).map(({ element }) => element), AssetContent.project())

    const bytes = await zip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
    })
    await TauriFileSystem.writeBinaryFile(targetPath, bytes)
    rememberDialogFolder('project', targetPath)
    ProjectSession.markSaved(rootNode, targetPath)
    ProjectSession.updateFromRoot(get(TreeStore.rootNode))
    return get(ProjectSession.store)
  }

  export const saveAs = async (): Promise<SaveResult> => {
    const selectedPath = await NativeDialogController.save({
      title: 'Save Mebaco project',
      defaultPath: getDialogDefaultPath('project'),
      filters: projectFilters,
    })
    if (selectedPath == null) return { status: 'cancelled' }

    const session = await writeProject(selectedPath)
    return { status: 'saved', mode: 'new', fileName: session.fileName }
  }

  export const save = async (): Promise<SaveResult> => {
    const session = get(ProjectSession.store)
    if (session.path == null) {
      return saveAs()
    }
    if (!session.isDirty) return { status: 'unchanged' }

    await writeProject(session.path)
    ToastController.show('Project saved successfully.', { tone: 'success' })
    return { status: 'saved', mode: 'overwrite', fileName: session.fileName }
  }

  export const openFile = async (): Promise<boolean> => {
    if (!McpUserEditGuard.allows()) return false
    const selectedPath = await NativeDialogController.open({
      title: 'Open Mebaco project',
      defaultPath: getDialogDefaultPath('project'),
      multiple: false,
      filters: projectFilters,
    })
    if (typeof selectedPath !== 'string') return false

    const zip = await readArchive(selectedPath)
    const { manifest, projectJson } = await readProject(zip)

    // Recheck after the native dialog and file I/O, before any project state changes.
    if (!McpUserEditGuard.allows()) return false
    if (manifest.schemaGen < SCHEMA_GEN) {
      await migrateAndSave(zip, manifest, projectJson, selectedPath)
      return false
    }
    const assets = await AssetContent.read(zip, AssetImportCatalog.collect(projectJson.rootNode).map(({ element }) => element))
    if (!McpUserEditGuard.allows()) return false
    ExpressionVerificationStore.clear()
    AssetContent.replaceProject(assets)
    TreeStore.replaceRoot(projectJson.rootNode)
    ProjectSession.markSaved(get(TreeStore.rootNode), selectedPath)
    rememberDialogFolder('project', selectedPath)
    return true
  }

  export const startEmpty = () => {
    McpUserEditGuard.assertAllowed()
    ExpressionVerificationStore.clear()
    AssetContent.replaceProject()
    TreeStore.replaceRoot(ProjectTreeFactory.createRootNode())
    ProjectSession.startNew(get(TreeStore.rootNode))
  }

  export const close = () => {
    McpUserEditGuard.assertAllowed()
    ExpressionVerificationStore.clear()
    AssetContent.replaceProject()
    ProjectSession.clear()
    TreeStore.replaceRoot(ProjectTreeFactory.createRootNode())
  }

  export const saveWithAlert = async () => {
    try {
      await save()
    } catch (error) {
      console.error('Failed to save project:', error)
      alert(error instanceof Error ? error.message : 'Failed to save project.')
    }
  }

  export const saveAsWithAlert = async () => {
    try {
      await saveAs()
    } catch (error) {
      console.error('Failed to save project:', error)
      alert(error instanceof Error ? error.message : 'Failed to save project.')
    }
  }

  export const openFileWithAlert = async (): Promise<boolean> => {
    try {
      return await openFile()
    } catch (error) {
      console.error('Failed to open project:', error)
      alert(error instanceof Error ? error.message : 'Failed to open project.')
      return false
    }
  }
}

export default ProjectFile
