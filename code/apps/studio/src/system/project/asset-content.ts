import type JSZip from 'jszip'
import type Asset from '@system/model/asset/asset'

namespace AssetContent {
  export type Store = Map<string, Uint8Array<ArrayBuffer>>
  let current: Store = new Map()
  export const project = (): Store => current
  export const replaceProject = (contents: Store = new Map()) => { current = contents }

  const checksum = async (bytes: Uint8Array<ArrayBuffer>): Promise<string> => (
    [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map((byte) => byte.toString(16).padStart(2, '0')).join('')
  )

  const validatePath = (path: string) => {
    if (typeof path !== 'string' || path.split('/').some((part) => (
      part === '' || part === '.' || part === '..' || /[<>:"\\|?*\u0000-\u001f]|[ .]$/.test(part)
      || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part)
    ))) throw new Error(`Invalid asset path '${path}'.`)
  }

  const validateLayout = (files: readonly Asset.File[], directories: readonly string[]) => {
    const paths = new Map<string, boolean>()
    const put = (path: string, directory: boolean) => {
      validatePath(path)
      const key = path.toLowerCase()
      if (paths.has(key)) throw new Error(`Duplicate asset path '${path}'.`)
      const slash = key.lastIndexOf('/')
      if (slash >= 0 && paths.get(key.slice(0, slash)) !== true) {
        throw new Error(`Missing parent for asset path '${path}'.`)
      }
      paths.set(key, directory)
    }
    for (const path of [...directories].sort()) put(path, true)
    for (const file of files) put(file.path, false)
  }

  const contentHash = (type: Asset.Type, files: readonly Asset.File[], directories: readonly string[]) => (
    type === 'file' ? Promise.resolve(files[0]!.hash)
      : checksum(new TextEncoder().encode(JSON.stringify({ files, directories })))
  )

  export const create = async (
    type: Asset.Type,
    name: string,
    input: ReadonlyMap<string, Uint8Array<ArrayBuffer>>,
    directories: readonly string[],
    store: Store,
    signal?: AbortSignal,
  ): Promise<Asset.Content> => {
    const files: Asset.File[] = []
    for (const path of [...input.keys()].sort()) {
      signal?.throwIfAborted()
      const bytes = input.get(path)!
      files.push({ path, hash: await checksum(bytes), size: bytes.byteLength })
    }
    const sorted = [...directories].sort()
    validateLayout(files, sorted)
    if (type === 'file' && (files.length !== 1 || sorted.length !== 0 || files[0]?.path !== name)) {
      throw new Error('A file asset requires exactly one file.')
    }
    const hash = await contentHash(type, files, sorted)
    signal?.throwIfAborted()
    for (const file of files) store.set(file.hash, input.get(file.path)!)
    return { name, hash, files, directories: sorted }
  }

  export const getFile = (store: Store, file: Asset.File): Uint8Array<ArrayBuffer> => {
    const bytes = store.get(file.hash)
    if (bytes == null || bytes.byteLength !== file.size) throw new Error(`Asset file '${file.path}' is unavailable.`)
    return bytes
  }

  const archiveRoot = (asset: Asset.Element): string => {
    if (!/^[0-9a-f-]{36}$/.test(asset.assetId)) throw new Error(`Invalid internal ID for asset '${asset.id}'.`)
    return `assets/${asset.assetId}`
  }

  export const read = async (zip: JSZip, assets: readonly Asset.Element[]): Promise<Store> => {
    const store: Store = new Map()
    const seen = new Set<string>()
    for (const asset of assets) {
      if (seen.has(asset.assetId)) throw new Error(`Duplicate asset '${asset.id}'.`)
      seen.add(asset.assetId)
      const root = archiveRoot(asset)
      if (asset.type !== 'file' && asset.type !== 'directory') throw new Error(`Invalid type for asset '${asset.id}'.`)
      if (asset.content == null) continue
      const { name, files, directories, hash } = asset.content
      if (typeof name !== 'string' || !Array.isArray(files) || !Array.isArray(directories)
        || (asset.type === 'file' && (files.length !== 1 || directories.length !== 0 || files[0]?.path !== name))) {
        throw new Error(`Invalid content for asset '${asset.id}'.`)
      }
      validateLayout(files, directories)
      if (await contentHash(asset.type, files, directories) !== hash) throw new Error(`Invalid hash for asset '${asset.id}'.`)
      for (const file of files) {
        const entry = zip.file(`${root}/${file.path}`)
        if (entry == null || entry.unsafeOriginalName !== `${root}/${file.path}`) {
          throw new Error(`Missing file '${file.path}' in asset '${asset.id}'.`)
        }
        const bytes = new Uint8Array(await entry.async('arraybuffer'))
        if (bytes.byteLength !== file.size || await checksum(bytes) !== file.hash) {
          throw new Error(`Asset file '${file.path}' does not match its saved hash.`)
        }
        store.set(file.hash, bytes)
      }
    }
    return store
  }

  export const write = (zip: JSZip, assets: readonly Asset.Element[], store: Store): void => {
    zip.folder('assets')
    for (const asset of assets) {
      if (asset.content == null) continue
      const root = archiveRoot(asset)
      for (const directory of asset.content.directories) zip.folder(`${root}/${directory}`)
      for (const file of asset.content.files) zip.file(`${root}/${file.path}`, getFile(store, file))
    }
  }
}

export default AssetContent
