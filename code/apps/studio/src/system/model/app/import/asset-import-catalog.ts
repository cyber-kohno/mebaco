import type Asset from '@system/model/asset/asset'
import type TreeNode from '@system/model/tree/tree-node'
import TransitionImportCatalog from './transition-import-catalog'

namespace AssetImportCatalog {
  export type AssetNode = TreeNode.Node & { element: Asset.Element }

  export const collect = (root: TreeNode.Node): AssetNode[] => {
    const common = root.children.find((node) => node.element.kind === 'common')
    const assets = common?.children.find((node) => node.element.kind === 'assets')
    return (assets?.children ?? []).filter((node): node is AssetNode => node.element.kind === 'asset')
  }

  export const getIds = (app: TreeNode.Node): readonly string[] => {
    const imports = app.children.find((node) => node.element.kind === 'imports')
    const assets = imports?.children.find((node) => node.element.kind === 'asset-imports')?.element
    return assets?.kind === 'asset-imports' ? assets.assetIds : []
  }

  export const getImported = (root: TreeNode.Node, app: TreeNode.Node): AssetNode[] => {
    const ids = new Set(getIds(app))
    return collect(root).filter(({ element }) => ids.has(element.assetId))
  }

  export const getVisible = (root: TreeNode.Node, targetNodeId: number): AssetNode[] => {
    const app = TransitionImportCatalog.findOwnerApp(root, targetNodeId)
    return app == null ? collect(root) : getImported(root, app)
  }

  export const resolveVisible = (root: TreeNode.Node, targetNodeId: number, id: string, type: Asset.Type): AssetNode | undefined => (
    getVisible(root, targetNodeId).find(({ element }) => element.id === id && element.type === type)
  )
}

export default AssetImportCatalog
