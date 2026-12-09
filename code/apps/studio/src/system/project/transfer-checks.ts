import TreeNode from '@system/model/tree/tree-node'
import ReferenceGraph from '@system/model/reference/reference-graph'

export const getName = (node: TreeNode.Node) => 'id' in node.element && typeof node.element.id === 'string'
  ? node.element.id
  : ''

export const describe = (root: TreeNode.Node, nodeId: number) => TreeNode.findPath(root, nodeId)?.slice(1).map((node) => {
  const name = getName(node)
  return name ? `${node.element.kind} ${name}` : node.element.kind
}).join(' / ') || `node-${nodeId}`

export const indexNodes = (root: TreeNode.Node): Map<number, TreeNode.Node> => {
  const nodes = new Map<number, TreeNode.Node>()
  const visit = (node: TreeNode.Node) => {
    if (!Number.isSafeInteger(node.id) || nodes.has(node.id)) {
      throw new Error(`Invalid or duplicate tree node ID ${node.id}.`)
    }
    nodes.set(node.id, node)
    node.children.forEach(visit)
  }
  visit(root)
  return nodes
}

const edgeKey = (edge: ReferenceGraph.SemanticDependency, mapId = (id: number) => id) => JSON.stringify([
  mapId(edge.sourceNodeId), edge.sourceLabel, edge.sourceType, mapId(edge.targetNodeId),
])

export const checkTransferredReferences = (
  expectedEdges: readonly ReferenceGraph.SemanticDependency[],
  nextEdges: readonly ReferenceGraph.SemanticDependency[],
  nodeIds: ReadonlyMap<number, number>,
) => {
  const importedIds = new Set(nodeIds.values())
  const expected = new Set(expectedEdges.map((edge) => edgeKey(edge, (id) => nodeIds.get(id) ?? id)))
  const actual = new Set(nextEdges.filter((edge) => importedIds.has(edge.sourceNodeId)).map((edge) => edgeKey(edge)))
  return expected.size === actual.size && [...expected].every((key) => actual.has(key))
}

export const checkExistingReferences = (
  destination: TreeNode.Node,
  nextEdges: readonly ReferenceGraph.SemanticDependency[],
  importedIds: ReadonlySet<number>,
) => {
  const previous = new Map(ReferenceGraph.collectSemanticDependencies(destination).map((edge) => [edgeKey(edge), edge]))
  const next = new Map(nextEdges.filter((edge) => !importedIds.has(edge.sourceNodeId)).map((edge) => [edgeKey(edge), edge]))
  const affected = new Set([
    ...[...previous].filter(([key]) => !next.has(key)).map(([, edge]) => describe(destination, edge.sourceNodeId)),
    ...[...next].filter(([key]) => !previous.has(key)).map(([, edge]) => describe(destination, edge.sourceNodeId)),
  ])
  if (affected.size > 0) throw new Error(['Import would change existing references.', ...affected].join('\n'))
}
