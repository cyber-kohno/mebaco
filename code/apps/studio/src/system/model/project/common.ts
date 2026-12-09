import TreeNode from '@system/model/tree/tree-node'

namespace Common {
  export type Kind = 'common'
  export type Element = { kind: Kind }

  export const create = (): Element => ({ kind: 'common' })

  export const findDeclares = (rootNode: TreeNode.Node): TreeNode.Node | undefined => (
    (rootNode.element.kind === 'common' ? rootNode : rootNode.children.find((node) => node.element.kind === 'common'))
      ?.children.find((node) => node.element.kind === 'declares')
  )

  export const isDeclarationNode = (rootNode: TreeNode.Node, nodeId: number): boolean => {
    const declares = findDeclares(rootNode)
    return declares != null && TreeNode.findNode(declares, nodeId) != null
  }
}

export default Common
