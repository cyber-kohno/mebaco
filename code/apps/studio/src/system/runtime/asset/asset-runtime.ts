import { invoke } from '@tauri-apps/api/core'
import type Asset from '@system/model/asset/asset'
import AssetImportCatalog from '@system/model/app/import/asset-import-catalog'
import type TreeNode from '@system/model/tree/tree-node'
import AssetContent from '@system/project/asset-content'

namespace AssetRuntime {
  export type File = Readonly<{ url: string; readText(encoding?: string): Promise<string> }>
  export type Namespace = Readonly<Record<string, File>>

  const mimeTypes: Readonly<Record<string, string>> = {
    avif: 'image/avif', bmp: 'image/bmp', gif: 'image/gif', ico: 'image/x-icon',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp',
    css: 'text/css',
    json: 'application/json', txt: 'text/plain', csv: 'text/csv', xml: 'application/xml',
    pdf: 'application/pdf', wasm: 'application/wasm', mp3: 'audio/mpeg', mp4: 'video/mp4',
    ogg: 'audio/ogg', wav: 'audio/wav', webm: 'video/webm', woff: 'font/woff', woff2: 'font/woff2',
  }

  const svgUrl = (bytes: Uint8Array<ArrayBuffer>): string => {
    let binary = ''
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
    }
    // An SVG opened as a document must not inherit the WebView's origin.
    return `data:image/svg+xml;base64,${btoa(binary)}`
  }

  export class Session {
    private readonly urls = new Map<string, string>()
    private readonly fileHandles = new Map<string, File>()
    private readonly mounts = new Map<string, Promise<string>>()

    constructor(private readonly project: TreeNode.Node, private readonly store: AssetContent.Store) {}

    private getFile(asset: Asset.Element): File {
      const existing = this.fileHandles.get(asset.assetId)
      if (existing != null) return existing
      const file = asset.content?.files[0]
      if (asset.type !== 'file' || file == null) throw new Error(`File asset '${asset.id}' has no contents.`)
      const bytes = AssetContent.getFile(this.store, file)
      const extension = file.path.split('.').at(-1)?.toLowerCase() ?? ''
      const type = Object.hasOwn(mimeTypes, extension) ? mimeTypes[extension] : 'application/octet-stream'
      const key = `${type}:${file.hash}`
      let url = this.urls.get(key)
      if (url == null) {
        url = type === 'image/svg+xml' ? svgUrl(bytes) : URL.createObjectURL(new Blob([bytes], { type }))
        this.urls.set(key, url)
      }
      const handle: File = Object.freeze({
        url,
        readText: async (encoding = 'utf8') => new TextDecoder(encoding, { fatal: true }).decode(bytes),
      })
      this.fileHandles.set(asset.assetId, handle)
      return handle
    }

    getNamespace(app: TreeNode.Node): Namespace {
      const namespace = Object.create(null) as Record<string, File>
      for (const { element } of AssetImportCatalog.getImported(this.project, app)) {
        if (element.type !== 'file') continue
        Object.defineProperty(namespace, element.id, { enumerable: true, get: () => this.getFile(element) })
      }
      return Object.freeze(namespace)
    }

    mountDirectory(app: TreeNode.Node, id: string, sessionId: string): Promise<string> {
      const asset = AssetImportCatalog.getImported(this.project, app).find(({ element }) => (
        element.id === id && element.type === 'directory'
      ))?.element
      if (asset == null) throw new Error(`Import the Folder Asset '${id}' before serving it.`)
      const key = `${sessionId}:${asset.assetId}`
      const existing = this.mounts.get(key)
      if (existing != null) return existing
      const mounted = this.writeDirectory(asset, sessionId).catch((error) => {
        this.mounts.delete(key)
        throw error
      })
      this.mounts.set(key, mounted)
      return mounted
    }

    private async writeDirectory(asset: Asset.Element, sessionId: string): Promise<string> {
      if (asset.content == null) throw new Error(`Folder asset '${asset.id}' has no contents.`)
      const { files, directories } = asset.content
      const metadata = new TextEncoder().encode(JSON.stringify({ directories, files, sessionId }))
      const payload = new Uint8Array(4 + metadata.byteLength + files.reduce((total, file) => total + file.size, 0))
      new DataView(payload.buffer).setUint32(0, metadata.byteLength, true)
      payload.set(metadata, 4)
      let offset = 4 + metadata.byteLength
      for (const file of files) {
        payload.set(AssetContent.getFile(this.store, file), offset)
        offset += file.size
      }
      return invoke<string>('resource_mount_asset', payload)
    }

    dispose(): void {
      for (const url of this.urls.values()) if (url.startsWith('blob:')) URL.revokeObjectURL(url)
      this.urls.clear()
      this.fileHandles.clear()
      this.mounts.clear()
    }
  }
}

export default AssetRuntime
