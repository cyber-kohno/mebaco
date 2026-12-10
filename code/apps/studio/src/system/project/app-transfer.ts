import AppId from '@system/model/app/app-id'
import TransitionImportCatalog from '@system/model/app/import/transition-import-catalog'
import ComponentReference from '@system/model/component/component-reference'
import DebugResourceBindingSync from '@system/model/debug/debug-resource-binding-sync'
import DefinitionCatalog from '@system/model/element/definition-catalog'
import Launcher from '@system/model/project/launcher'
import ReferenceGraph from '@system/model/reference/reference-graph'
import TreeNode from '@system/model/tree/tree-node'
import ElementRegistry from '@system/workspace/element-definition/element-registry'
import TreeTransferIdentity from '@system/workspace/tree/transfer/tree-transfer-identity'
import TreeTransferValidator from '@system/workspace/tree/transfer/tree-transfer-validator'
import { declarationKinds } from './common-declare-transfer'
import { compareDefinitionContent } from './definition-content-hash'
import { checkExistingReferences, checkTransferredReferences, describe, getName, indexNodes } from './transfer-checks'

type Node = TreeNode.Node
type Kind = Node['element']['kind']

const groups: ReadonlyArray<{ path: readonly Kind[]; kinds: readonly Kind[]; reuseExisting?: boolean }> = [
  { path: ['apps'], kinds: ['app'] },
  { path: ['launchers'], kinds: ['launcher'] },
  ...Object.entries(declarationKinds).map(([kind, kinds]) => ({
    path: ['common', 'declares', kind as keyof typeof declarationKinds] as const, kinds,
    reuseExisting: true,
  })),
  { path: ['common', 'resources'], kinds: ['directory-resource', 'text-resource', 'sqlite-resource'] },
  { path: ['common', 'assets'], kinds: ['asset'] },
  { path: ['common', 'storage'], kinds: ['key-value'] },
]

const getContainers = (root: Node) => {
  if (root.element.kind !== 'project') throw new Error('Invalid app transfer project root.')
  return groups.map(({ path, kinds }) => {
    const container = path.reduce((parent, kind) => {
      const matches = parent.children.filter((child) => child.element.kind === kind)
      if (matches.length !== 1) throw new Error(`Expected one ${kind} under ${parent.element.kind}.`)
      return matches[0]
    }, root)
    for (const child of container.children) {
      if (!kinds.includes(child.element.kind) || getName(child) === '') {
        throw new Error(`Invalid element under ${path.join(' / ')}.`)
      }
    }
    return container
  })
}

export const listTransferApps = (root: Node): string[] => root.children
  .find((node) => node.element.kind === 'apps')?.children
  .filter((node) => node.element.kind === 'app').map(getName) ?? []

const inspectSelection = (root: Node, appId: string, containers: readonly Node[]) => {
  AppId.assertValid(appId)
  const matchingApps = containers[0].children.filter((node) => getName(node) === appId)
  if (matchingApps.length !== 1) throw new Error(`Expected one App with ID '${appId}'. Found ${matchingApps.length}.`)

  const issues = new Map<number, Set<string>>()
  const report = (id: number, field: string, reference: string) => {
    const messages = issues.get(id) ?? new Set<string>()
    messages.add(`${describe(root, id)} (${field}) has an unresolved or dynamic reference to ${reference}.`)
    issues.set(id, messages)
  }
  const edges = ReferenceGraph.inspectDependencies(root, report, { checkDynamicReferences: true })
  const outgoing = new Map<number, ReferenceGraph.SemanticDependency[]>()
  for (const edge of edges) {
    const dependencies = outgoing.get(edge.sourceNodeId) ?? []
    dependencies.push(edge)
    outgoing.set(edge.sourceNodeId, dependencies)
  }

  // A reference into a definition selects its entire subtree, including bindings and local declarations.
  const owners = new Map<number, Node>()
  const indexOwner = (node: Node, owner: Node) => {
    owners.set(node.id, owner)
    node.children.forEach((child) => indexOwner(child, owner))
  }
  containers.forEach((container) => container.children.forEach((node) => indexOwner(node, node)))
  const selected = new Set<Node>(matchingApps)
  const problems = new Set<string>()
  const dependencies: ReferenceGraph.SemanticDependency[] = []
  const visit = (node: Node) => {
    issues.get(node.id)?.forEach((message) => problems.add(message))
    for (const edge of outgoing.get(node.id) ?? []) {
      dependencies.push(edge)
      const owner = owners.get(edge.targetNodeId)
      if (owner == null) {
        problems.add(`${describe(root, node.id)} depends on ${describe(root, edge.targetNodeId)} outside app transfer.`)
      } else {
        selected.add(owner)
      }
    }
    node.children.forEach(visit)
  }
  // Set iteration also visits newly discovered definitions and naturally terminates for cycles.
  for (const node of selected) visit(node)
  if (problems.size > 0) throw new Error(['App dependencies cannot be transferred.', ...problems].join('\n'))
  return { selected, dependencies }
}

const validateDefinitions = (root: Node, definitions: readonly Node[]) => {
  const knownKinds = new Set(ElementRegistry.listKinds())
  const identities = new Set<string>()
  for (const definition of definitions) {
    for (const [id, node] of indexNodes(definition)) {
      if (id < 1 || !knownKinds.has(node.element.kind)) throw new Error(`Invalid node at ${describe(root, id)}.`)
      const identity = DefinitionCatalog.getDefinitionId(node.element)
      if (identity != null) {
        if (typeof identity !== 'string' || identity === '' || identities.has(identity)) {
          throw new Error(`Invalid or duplicate internal ID at ${describe(root, id)}.`)
        }
        identities.add(identity)
      }
      const element = node.element
      if (element.kind === 'app') AppId.assertValid(element.id)
      if (element.kind === 'asset' && element.content == null) {
        throw new Error(`${describe(root, id)} has no asset content.`)
      }
      if (element.kind === 'transition' || element.kind === 'launcher') {
        const target = element.appId == null ? null : DefinitionCatalog.findNode(root, element.appId, new Set(['app']))
        const owner = TransitionImportCatalog.findOwnerApp(root, id)
        const option = target == null ? null : Launcher.getAppOption(target)
        if (option == null || (element.kind === 'transition'
          && (owner == null || !TransitionImportCatalog.canTransition(root, owner, option.componentId)))) {
          throw new Error(`${describe(root, id)} has an unavailable App target.`)
        }
        const error = ComponentReference.validateBindings(
          ComponentReference.stringifyBindings(element.argumentBindings), option,
        )
        if (error != null) throw new Error(`${describe(root, id)}: ${error}`)
      }
    }
    const error = TreeTransferValidator.validateSubtree(root, definition)
    if (error != null) throw new Error(`${describe(root, definition.id)}: ${error}`)
  }
}

const checkNames = (root: Node, containers: readonly Node[], importedIds?: ReadonlySet<number>) => {
  const issues = new Set<string>()
  const check = (nodes: readonly Node[]) => {
    const byName = new Map<string, Node[]>()
    for (const node of nodes) {
      const name = getName(node)
      const matches = byName.get(name) ?? []
      for (const other of matches) {
        if (importedIds == null || importedIds.has(node.id) || importedIds.has(other.id)) {
          issues.add(`${describe(root, node.id)} conflicts with ${describe(root, other.id)}.`)
        }
      }
      matches.push(node)
      byName.set(name, matches)
    }
  }
  containers.forEach((container) => check(container.children))
  const common = root.children.find((node) => node.element.kind === 'common')!
  const commonDeclares = common.children.find((node) => node.element.kind === 'declares')!
  const commonStyles = commonDeclares.children.find((node) => node.element.kind === 'styles')!
  const commonTypes = commonDeclares.children.find((node) => node.element.kind === 'types')!
  const commonConstants = commonDeclares.children.find((node) => node.element.kind === 'constants')!

  // App declarations are independent across Apps. Constants and globally declared types and
  // styles also share their names with the corresponding declarations visible from Common.
  for (const app of containers[0].children) {
    const declares = app.children.find((node) => node.element.kind === 'declares')
    declares?.children.forEach((manager) => check(manager.children))
    const constants = declares?.children.find((node) => node.element.kind === 'constants')
    const localNodes = [...indexNodes(app).values()]
    for (const [shared, scoped] of [
      [commonConstants.children, constants?.children ?? []],
      [commonStyles.children, localNodes.filter((node) => node.element.kind === 'style')],
      [commonTypes.children, localNodes.filter((node) => (
        node.element.kind === 'object-type' || node.element.kind === 'union-type' || node.element.kind === 'signature-type'
      ))],
    ] as const) {
      for (const local of scoped) {
        // Local declarations in unrelated frames may have the same name.
        shared.filter((node) => getName(node) === getName(local)).forEach((node) => check([node, local]))
      }
    }
  }
  if (issues.size > 0) throw new Error(['App transfer ID conflicts.', ...issues].join('\n'))
}

export const prepareAppExport = (root: Node, appId: string) => {
  indexNodes(root)
  const containers = getContainers(root)
  const { selected, dependencies } = inspectSelection(root, appId, containers)
  const containerIds = new Set(containers.map((node) => node.id))
  const ancestorIds = new Set(
    containers.flatMap((node) => TreeNode.findPath(root, node.id) ?? []).map((node) => node.id),
  )
  const prune = (node: Node): Node => ({
    id: node.id,
    isOpen: node.isOpen,
    element: node.id === root.id ? { kind: 'project' } : node.element,
    children: containerIds.has(node.id)
      ? node.children.filter((child) => selected.has(child)).map(TreeNode.clone)
      : node.children.filter((child) => ancestorIds.has(child.id)).map(prune),
  })
  const exportRoot = prune(root)
  const exported = getContainers(exportRoot)
  validateDefinitions(exportRoot, exported.flatMap((container) => container.children))
  checkNames(exportRoot, exported)
  const { dependencies: nextEdges } = inspectSelection(exportRoot, appId, exported)
  const nodeIds = new Map([...indexNodes(exportRoot).keys()].map((id) => [id, id]))
  if (!checkTransferredReferences(dependencies, nextEdges, nodeIds)) {
    throw new Error('Export would change a reference in the selected App or its dependencies.')
  }
  return { rootNode: exportRoot, dependencies: nextEdges }
}

export const planAppImport = async (source: Node, destination: Node, appId: string) => {
  const sourceIds = indexNodes(source)
  // Rebuild the selection to reject packages with nodes outside the stated App's dependencies.
  const { rootNode: closedSource, dependencies } = prepareAppExport(source, appId)
  if (indexNodes(closedSource).size !== sourceIds.size) throw new Error('Unexpected nodes in App export.')
  const containers = getContainers(closedSource)
  const nextRoot = TreeNode.clone(destination)
  const targetContainers = getContainers(nextRoot)
  const candidates: TreeTransferIdentity.ReusePair[] = []
  const additions = containers.map((container, index) => {
    if (!groups[index].reuseExisting) return container.children
    return container.children.filter((node) => {
      const matches = targetContainers[index].children.filter((target) => getName(target) === getName(node))
      if (matches.length !== 1) return true
      candidates.push({ key: describe(closedSource, node.id), source: node, destination: matches[0] })
      return false
    })
  })
  const reuse = TreeTransferIdentity.prepareReuse(candidates)
  const conflicts: string[] = []
  for (const comparison of reuse.comparisons) {
    const difference = await compareDefinitionContent(comparison.source, comparison.destination)
    if (difference != null) conflicts.push(`${comparison.key} differs at ${difference}.`)
  }
  if (conflicts.length > 0) throw new Error(['App transfer ID conflicts.', ...conflicts].join('\n'))

  const maxId = [...indexNodes(destination).keys()].reduce((max, id) => Math.max(max, id), 0)
  const { nodes, nodeIds, nextNodeId } = TreeTransferIdentity.copyForest(additions.flat(), maxId + 1, reuse.definitionIds)
  if (!Number.isSafeInteger(nextNodeId)) throw new Error('The current project has no room for additional tree node IDs.')

  let offset = 0
  additions.forEach((group, index) => {
    const end = offset + group.length
    targetContainers[index].children.push(...nodes.slice(offset, end))
    offset = end
  })
  const importedIds = new Set(nodeIds.values())
  checkNames(nextRoot, targetContainers, importedIds)
  validateDefinitions(nextRoot, nodes)
  const nextEdges = ReferenceGraph.collectSemanticDependencies(nextRoot)
  if (!checkTransferredReferences(dependencies, nextEdges, new Map([...nodeIds, ...reuse.nodeIds]))) {
    throw new Error('Import would change a reference in the selected App or its dependencies.')
  }
  checkExistingReferences(destination, nextEdges, importedIds)
  DebugResourceBindingSync.sync(nextRoot)
  return { root: nextRoot, appCount: additions[0].length, dependencyCount: nodes.length - 1, reusedDependencyCount: candidates.length }
}
