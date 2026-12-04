import TreeNode from '@system/model/tree/tree-node'
import ReferenceGraph from '@system/model/reference/reference-graph'
import ElementRegistry from '@system/workspace/element-definition/element-registry'
import TreeTransferIdentity from '@system/workspace/tree/transfer/tree-transfer-identity'
import TreeTransferValidator from '@system/workspace/tree/transfer/tree-transfer-validator'

const managerKinds = {
  constants: ['constant'],
  styles: ['style'],
  types: ['object-type', 'union-type', 'signature-type'],
  functions: ['function'],
  components: ['component'],
} as const

type ManagerKind = keyof typeof managerKinds
type Node = TreeNode.Node

const childrenOfKind = (node: Node, kind: string) => node.children.filter((child) => child.element.kind === kind)

const getSingleChild = (node: Node, kind: string): Node => {
  const children = childrenOfKind(node, kind)
  if (children.length !== 1) throw new Error(`Expected one ${kind} under ${node.element.kind}.`)
  return children[0]
}

const getName = (node: Node) => 'id' in node.element && typeof node.element.id === 'string'
  ? node.element.id
  : ''

const describe = (root: Node, nodeId: number) => TreeNode.findPath(root, nodeId)?.slice(1).map((node) => {
  const name = getName(node)
  return name ? `${node.element.kind} ${name}` : node.element.kind
}).join(' / ') || `node-${nodeId}`

const indexNodes = (root: Node): Map<number, Node> => {
  const nodes = new Map<number, Node>()
  const visit = (node: Node) => {
    if (!Number.isSafeInteger(node.id) || nodes.has(node.id)) {
      throw new Error(`Invalid or duplicate tree node ID ${node.id}.`)
    }
    nodes.set(node.id, node)
    node.children.forEach(visit)
  }
  visit(root)
  return nodes
}

const getDeclares = (root: Node) => getSingleChild(getSingleChild(root, 'common'), 'declares')

const getManagers = (declares: Node) => {
  const kinds = Object.keys(managerKinds) as ManagerKind[]
  if (declares.children.length !== kinds.length) throw new Error('Invalid Common / Declares structure.')
  return kinds.map((kind) => {
    const manager = getSingleChild(declares, kind)
    const allowed: readonly string[] = managerKinds[kind]
    for (const child of manager.children) {
      if (!allowed.includes(child.element.kind) || !getName(child)) {
        throw new Error(`Invalid declaration under Common / Declares / ${kind}.`)
      }
    }
    return { kind, manager }
  })
}

const collectConflicts = (
  source: Node,
  managers: ReturnType<typeof getManagers>,
  destination?: Node,
): string[] => {
  const existing = destination == null ? null : getManagers(getDeclares(destination))
  const apps = destination?.children.find((node) => node.element.kind === 'apps')?.children ?? []
  const appConstants = apps.flatMap((app) => app.children.find((node) => node.element.kind === 'declares')
    ?.children.find((node) => node.element.kind === 'constants')?.children ?? [])
  const typeKinds: readonly string[] = managerKinds.types
  const existingTypes = destination == null ? [] : [...indexNodes(destination).values()]
    .filter((node) => typeKinds.includes(node.element.kind))

  return managers.flatMap(({ kind, manager }, index) => {
    const destinationChildren = existing?.[index].manager.children ?? []
    const destinationCandidates = kind === 'types' ? existingTypes : kind === 'constants'
      ? [...destinationChildren, ...appConstants]
      : destinationChildren
    const seen = new Map<string, Node>()
    return manager.children.flatMap((node) => {
      const name = getName(node)
      const previous = seen.get(name)
      seen.set(name, previous ?? node)
      const conflicts = previous == null ? [] : [`${describe(source, node.id)} (input node-${node.id}) duplicates ${describe(source, previous.id)} (input node-${previous.id}).`]
      if (destination != null) {
        for (const other of destinationCandidates.filter((candidate) => getName(candidate) === name)) {
          conflicts.push(`${describe(source, node.id)} (input) conflicts with ${describe(destination, other.id)} (current project).`)
        }
      }
      return conflicts
    })
  })
}

const inspectSource = (root: Node, destination?: Node) => {
  indexNodes(root)
  const declares = getDeclares(root)
  const managers = getManagers(declares)
  const conflicts = collectConflicts(root, managers, destination)
  if (conflicts.length > 0) throw new Error(['Declaration ID conflicts.', ...conflicts].join('\n'))

  const definitions = managers.flatMap(({ manager }) => manager.children)
  const ids = new Set<number>()
  const knownKinds = new Set(ElementRegistry.listKinds())
  for (const definition of definitions) {
    for (const [id, node] of indexNodes(definition)) {
      if (id < 1 || !knownKinds.has(node.element.kind)) throw new Error(`Invalid declaration node at ${describe(root, id)}.`)
      ids.add(id)
    }
  }
  if (ids.size === 0) return { declares, managers, definitions, dependencies: [] }

  const issues = new Set<string>()
  const dependencies = ReferenceGraph.inspectDependencies(root, (id, field, reference) => {
    if (ids.has(id)) issues.add(`${describe(root, id)} (${field}) has an unresolved reference to ${reference}.`)
  }).filter((dependency) => ids.has(dependency.sourceNodeId))
  for (const dependency of dependencies) {
    if (!ids.has(dependency.targetNodeId)) {
      issues.add(`${describe(root, dependency.sourceNodeId)} (${dependency.sourceLabel}) depends on ${describe(root, dependency.targetNodeId)} outside Common / Declares.`)
    }
  }
  for (const node of definitions) {
    const error = TreeTransferValidator.validateSubtree(root, node)
    if (error != null) issues.add(`${describe(root, node.id)}: ${error}`)
  }
  if (issues.size > 0) throw new Error(['Common / Declares cannot be transferred.', ...issues].join('\n'))
  return { declares, managers, definitions, dependencies }
}

const edgeKey = (edge: ReferenceGraph.SemanticDependency, mapId = (id: number) => id) => JSON.stringify([
  mapId(edge.sourceNodeId), edge.sourceLabel, edge.sourceType, mapId(edge.targetNodeId),
])

export const prepareCommonDeclareExport = (root: Node) => {
  const { declares, definitions } = inspectSource(root)
  return { declares, count: definitions.length }
}

export const planCommonDeclareImport = (source: Node, destination: Node) => {
  const { managers, definitions, dependencies } = inspectSource(source, destination)
  if (definitions.length === 0) return { root: destination, count: 0 }

  const nextRoot = TreeNode.clone(destination)
  const nextManagers = getManagers(getDeclares(nextRoot))
  let maximumNodeId = 0
  for (const id of indexNodes(destination).keys()) maximumNodeId = Math.max(maximumNodeId, id)
  const { nodes, nodeIds, nextNodeId } = TreeTransferIdentity.copyForest(definitions, maximumNodeId + 1)
  if (!Number.isSafeInteger(nextNodeId)) throw new Error('The current project has no room for additional tree node IDs.')
  let offset = 0
  managers.forEach(({ manager }, index) => {
    const end = offset + manager.children.length
    nextManagers[index].manager.children.push(...nodes.slice(offset, end))
    offset = end
  })

  const importedIds = new Set(nodeIds.values())
  const previousEdges = ReferenceGraph.collectSemanticDependencies(destination)
  const nextEdges = ReferenceGraph.collectSemanticDependencies(nextRoot)
  const compare = (expected: ReadonlySet<string>, actual: ReadonlySet<string>) => (
    expected.size === actual.size && [...expected].every((key) => actual.has(key))
  )
  const expected = new Set(dependencies.map((edge) => edgeKey(edge, (id) => nodeIds.get(id) ?? id)))
  const imported = new Set(nextEdges.filter((edge) => importedIds.has(edge.sourceNodeId)).map((edge) => edgeKey(edge)))
  if (!compare(expected, imported)) throw new Error('Import would change a reference in Common / Declares.')

  const previous = new Map(previousEdges.map((edge) => [edgeKey(edge), edge]))
  const next = new Map(nextEdges.filter((edge) => !importedIds.has(edge.sourceNodeId)).map((edge) => [edgeKey(edge), edge]))
  const affected = new Set([
    ...[...previous].filter(([key]) => !next.has(key)).map(([, edge]) => describe(destination, edge.sourceNodeId)),
    ...[...next].filter(([key]) => !previous.has(key)).map(([, edge]) => describe(destination, edge.sourceNodeId)),
  ])
  if (affected.size > 0) throw new Error(['Import would change existing references.', ...affected].join('\n'))

  return { root: nextRoot, count: definitions.length }
}
