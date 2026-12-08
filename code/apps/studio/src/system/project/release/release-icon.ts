import { invoke } from '@tauri-apps/api/core'
import type Asset from '@system/model/asset/asset'
import AssetImportCatalog from '@system/model/app/import/asset-import-catalog'
import type TreeNode from '@system/model/tree/tree-node'
import AssetContent from '../asset-content'

const maxIconBytes = 8 * 1024 * 1024

const iconFormat = (name: string): 'png' | 'ico' | undefined => {
  const extension = name.slice(name.lastIndexOf('.') + 1).toLowerCase()
  if (name.includes('.') && (extension === 'png' || extension === 'ico')) return extension
}

const iconFile = (asset: Asset.Element): Asset.File | undefined => (
  asset.type === 'file' && asset.content?.files.length === 1 ? asset.content.files[0] : undefined
)

export const getIconAssets = (root: TreeNode.Node) => AssetImportCatalog.collect(root).filter(({ element }) => {
  const file = iconFile(element)
  return file != null && iconFormat(file.path) != null && file.size > 0 && file.size <= maxIconBytes
})

export const prepareReleaseIcon = async (root: TreeNode.Node, id: string): Promise<Uint8Array> => {
  const asset = AssetImportCatalog.collect(root).find(({ element }) => element.id === id)?.element
  if (asset == null) throw new Error('Asset not found.')
  const file = iconFile(asset)
  if (file == null) throw new Error('Select a File Asset with content.')
  const format = iconFormat(file.path)
  if (format == null) throw new Error('Select a PNG or ICO file.')
  if (file.size === 0 || file.size > maxIconBytes) throw new Error('The icon must be nonempty and at most 8 MiB.')
  const bytes = AssetContent.getFile(AssetContent.project(), file)
  const prepared = await invoke<ArrayBuffer>('bundle_executable_prepare_icon', bytes, {
    headers: { 'bundle-icon-format': format },
  })
  return new Uint8Array(prepared)
}
