import { get } from 'svelte/store'
import type TreeNode from '@system/model/tree/tree-node'
import TreeStore from '@system/workspace/tree/state'
import McpUserEditGuard from '@system/mcp/mcp-user-edit-guard'
import NativeDialogController from '../ui/native-dialog-controller'
import { SCHEMA_GEN } from '../version'
import { planCommonDeclareImport, prepareCommonDeclareExport } from './common-declare-transfer'
import ProjectFile from './project-file'
import { migrateProjectTree } from './project-migrations'
import ProjectSession from './project-session-store'
import { createExportArchive, readExportArchive, saveExportArchive } from './export-archive'
import Common from '@system/model/project/common'
import Project from '@system/model/project/project'

type Result = { status: 'cancelled' } | { status: 'empty' } | { status: 'done'; count: number }

const readSource = async (path: string): Promise<TreeNode.Node> => {
  if (path.toLowerCase().endsWith('.mbc')) {
    const zip = await ProjectFile.readArchive(path)
    const { manifest, projectJson } = await ProjectFile.readProject(zip)
    migrateProjectTree(projectJson.rootNode, manifest.schemaGen, SCHEMA_GEN)
    return projectJson.rootNode
  }

  const { data: declares } = await readExportArchive(path, 'common-declare')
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
    filters: [{ name: 'Mebaco project or export', extensions: ['mbc', 'mbcexp'] }],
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

  const zip = createExportArchive('common-declare', declares)
  if (!await saveExportArchive(zip, 'Export Common / Declares', name)) return { status: 'cancelled' }
  return { status: 'done', count }
}
