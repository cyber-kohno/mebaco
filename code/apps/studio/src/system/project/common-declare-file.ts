import { get } from 'svelte/store'
import JSZip from 'jszip'
import type TreeNode from '@system/model/tree/tree-node'
import TreeStore from '@system/workspace/tree/state'
import McpUserEditGuard from '@system/mcp/mcp-user-edit-guard'
import NativeDialogController from '../ui/native-dialog-controller'
import TauriFileSystem from '../infra/tauri/filesystem'
import { SCHEMA_GEN } from '../version'
import { planCommonDeclareImport, prepareCommonDeclareExport } from './common-declare-transfer'
import ProjectFile from './project-file'
import { migrateProjectTree } from './project-migrations'
import ProjectSession from './project-session-store'
import { getDialogDefaultPath, rememberDialogFolder } from './project-dialog-folders'
import Common from '@system/model/project/common'
import Project from '@system/model/project/project'

const format = 'mebaco-common-declare'
const extension = '.mbcdcl'
const version = 1
const declareFilter = { name: 'Mebaco Common / Declares', extensions: ['mbcdcl'] }

type Result = { status: 'cancelled' } | { status: 'empty' } | { status: 'done'; count: number }

const readSource = async (path: string): Promise<TreeNode.Node> => {
  const normalizedPath = path.toLowerCase()
  if (!normalizedPath.endsWith('.mbc') && !normalizedPath.endsWith(extension)) {
    throw new Error('Choose a .mbc or .mbcdcl file.')
  }
  const zip = await ProjectFile.readArchive(path)
  if (normalizedPath.endsWith('.mbc')) {
    const { manifest, projectJson } = await ProjectFile.readProject(zip)
    migrateProjectTree(projectJson.rootNode, manifest.schemaGen, SCHEMA_GEN)
    return projectJson.rootNode
  }

  const manifestFile = zip.file('manifest.json')
  const dataFile = zip.file('declares.json')
  if (manifestFile == null || dataFile == null) throw new Error('Common / Declares archive is missing required entries.')
  const manifestText = await manifestFile.async('string')
  const manifest = ProjectFile.parseManifest(manifestText, format)
  ProjectFile.assertCompatible(manifest)
  const { version: fileVersion } = JSON.parse(manifestText) as { version?: unknown }
  if (fileVersion !== version || manifest.schemaGen !== SCHEMA_GEN) {
    throw new Error('Unsupported Common / Declares archive version.')
  }

  const declares: unknown = JSON.parse(await dataFile.async('string'))
  if (!ProjectFile.isTreeNode(declares) || declares.element.kind !== 'declares') {
    throw new Error('Invalid Common / Declares archive data.')
  }
  return {
    id: -1,
    isOpen: true,
    element: Project.create(),
    children: [{ id: -2, isOpen: true, element: Common.create(), children: [declares] }],
  }
}

export const importCommonDeclare = async (): Promise<Result> => {
  McpUserEditGuard.assertAllowed()
  const destination = get(TreeStore.rootNode)
  const revision = get(TreeStore.revision)
  const path = await NativeDialogController.open({
    title: 'Import Common / Declares',
    multiple: false,
    filters: [{ name: 'Mebaco project or Common / Declares', extensions: ['mbc', 'mbcdcl'] }],
  })
  if (typeof path !== 'string') return { status: 'cancelled' }
  const source = await readSource(path)
  if (destination !== get(TreeStore.rootNode) || revision !== get(TreeStore.revision)) {
    throw new Error('The current project changed during import. Run import common-declare again.')
  }

  const plan = planCommonDeclareImport(source, destination)
  if (plan.count === 0) return { status: 'empty' }
  TreeStore.transaction({ source: 'user', label: 'Import Common / Declares', expectedRevision: revision }, () => {
    TreeStore.commitRootChange(plan.root)
  })
  return { status: 'done', count: plan.count }
}

export const exportCommonDeclare = async (): Promise<Result> => {
  const { declares, count } = prepareCommonDeclareExport(get(TreeStore.rootNode))
  if (count === 0) return { status: 'empty' }
  const name = get(ProjectSession.store).fileName?.replace(/\.mbc$/i, '') ?? 'common-declare'

  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify({ ...ProjectFile.createManifest(format), version }))
  zip.file('declares.json', JSON.stringify(declares))
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
  const path = await NativeDialogController.save({
    title: 'Export Common / Declares',
    defaultPath: getDialogDefaultPath('export', `${name}${extension}`),
    filters: [declareFilter],
  })
  if (path == null) return { status: 'cancelled' }
  if (!path.toLowerCase().endsWith(extension)) throw new Error('Choose a file name ending in .mbcdcl.')
  await TauriFileSystem.writeBinaryFile(path, bytes)
  rememberDialogFolder('export', path)
  return { status: 'done', count }
}
