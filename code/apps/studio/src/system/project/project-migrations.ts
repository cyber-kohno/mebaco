import type TreeNode from '@system/model/tree/tree-node'
import DebugLog from '@system/model/debug/debug-log'
import ResourceImports from '@system/model/app/import/resource-imports'
import StorageImports from '@system/model/app/import/storage-imports'
import Storage from '@system/model/storage/storage'
import Release from '@system/model/release/release'
import Bundles from '@system/model/release/bundles'
import Constants from '@system/model/declaration/constants'
import Assets from '@system/model/asset/assets'
import AssetImports from '@system/model/app/import/asset-imports'

const migrate1To2 = (root: TreeNode.Node): void => {
  const resourceIds: string[] = []
  let nextNodeId = 1
  const inspect = (node: TreeNode.Node) => {
    nextNodeId = Math.max(nextNodeId, node.id + 1)
    if (node.element.kind === 'directory-resource' || node.element.kind === 'text-resource'
      || node.element.kind === 'sqlite-resource') resourceIds.push(node.element.resourceId)
    node.children.forEach(inspect)
  }
  inspect(root)

  const createNode = (element: TreeNode.Node['element']): TreeNode.Node => ({
    id: nextNodeId++, element, isOpen: true, children: [],
  })

  // Generation 1 had older variants that Studio normalized when opening them.
  if (root.element.kind === 'project' && root.element.projectId == null) {
    root.element.projectId = crypto.randomUUID()
  }
  const visit = (node: TreeNode.Node) => {
    const { element } = node
    if (element.kind === 'debug-log') {
      node.element = {
        kind: 'debug-log',
        level: DebugLog.parseLevel(element.level),
        overrides: element.overrides ?? [],
      }
    }
    if (element.kind === 'effect' && 'trigger' in element) delete element.trigger
    if (element.kind === 'declares' && !node.children.some((child) => child.element.kind === 'constants')) {
      node.children.unshift(createNode(Constants.create()))
    }
    if (element.kind === 'app') {
      const imports = node.children.find((child) => child.element.kind === 'imports')
      if (imports != null && !imports.children.some((child) => child.element.kind === 'resource-imports')) {
        imports.children.push(createNode({ ...ResourceImports.create(), resourceIds: [...resourceIds] }))
      }
      if (imports != null && !imports.children.some((child) => child.element.kind === 'storage-imports')) {
        imports.children.push(createNode(StorageImports.create()))
      }
    }
    node.children.forEach(visit)
  }
  visit(root)

  const common = root.children.find((child) => child.element.kind === 'common')
  if (common != null && !common.children.some((child) => child.element.kind === 'storage')) {
    common.children.push(createNode(Storage.create()))
  }
  let release = root.children.find((child) => child.element.kind === 'release')
  if (release == null) {
    release = createNode(Release.create())
    const launchersIndex = root.children.findIndex((child) => child.element.kind === 'launchers')
    root.children.splice(launchersIndex < 0 ? root.children.length : launchersIndex + 1, 0, release)
  }
  if (!release.children.some((child) => child.element.kind === 'bundles')) {
    release.children.push(createNode(Bundles.create()))
  }
}

const migrate2To3 = (root: TreeNode.Node): void => {
  const nodes: TreeNode.Node[] = []
  const collect = (node: TreeNode.Node) => {
    nodes.push(node)
    node.children.forEach(collect)
  }
  collect(root)
  let nextNodeId = nodes.reduce((next, node) => Math.max(next, node.id + 1), 1)
  const append = (parent: TreeNode.Node, element: TreeNode.Node['element']) => {
    if (!parent.children.some((child) => child.element.kind === element.kind)) {
      parent.children.push({ id: nextNodeId++, element, isOpen: true, children: [] })
    }
  }
  for (const node of nodes) {
    if (node.element.kind === 'common') append(node, Assets.create())
    if (node.element.kind === 'imports') append(node, AssetImports.create())
  }
}

// Each entry upgrades the detached project tree by exactly one generation.
const steps = new Map<number, (root: TreeNode.Node) => void>([[1, migrate1To2], [2, migrate2To3]])

export const migrateProjectTree = (root: TreeNode.Node, from: number, to: number): void => {
  for (let generation = from; generation < to; generation++) {
    const step = steps.get(generation)
    const transition = `Gen ${generation} → Gen ${generation + 1}`
    if (step == null) throw new Error(`Project migration is unavailable for ${transition}.`)
    try {
      step(root)
    } catch (error) {
      throw new Error(`Project migration failed for ${transition}.`, { cause: error })
    }
  }
}
