import ContentHost from '@system/model/element/content-host'
import TreeNode from '@system/model/tree/tree-node'

namespace StyleScope {
  const getChildScope = (
    scope: readonly number[],
    parent: TreeNode.Node,
    child: TreeNode.Node,
  ): readonly number[] => {
    if (child.element.kind === 'app' || child.element.kind === 'retention') {
      return [...scope, child.id]
    }
    if (child.element.kind === 'elements') {
      const retention = ContentHost.getRetentionNode(parent)
      if (retention != null) return [...scope, retention.id]
    }
    return scope
  }

  export const getReservedNames = (
    root: TreeNode.Node,
    targetNodeId: number,
  ): string[] => {
    const path = TreeNode.findPath(root, targetNodeId)
    if (path == null) return []
    const targetScope = path.slice(1).reduce<readonly number[]>(
      (scope, node, index) => getChildScope(scope, path[index], node),
      [],
    )

    const names = new Set<string>()
    const collect = (node: TreeNode.Node, scope: readonly number[]) => {
      // Only equal scopes and ancestor or descendant scopes can overlap.
      if (scope.some((id, index) => index < targetScope.length && targetScope[index] !== id)) return
      if (node.id !== targetNodeId && node.element.kind === 'style') names.add(node.element.id)
      node.children.forEach((child) => collect(child, getChildScope(scope, node, child)))
    }

    collect(root, [])
    return [...names]
  }
}

export default StyleScope
