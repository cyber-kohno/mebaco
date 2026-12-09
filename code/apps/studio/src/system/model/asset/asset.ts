namespace Asset {
  export type Kind = 'asset'
  export type Type = 'file' | 'directory'
  export type File = { path: string; hash: string; size: number }
  export type Content = { name: string; hash: string; files: File[]; directories: string[] }
  export type Element = { kind: Kind; assetId: string; id: string; type: Type; content: Content | null }

  export const bytesPerMiB = 1024 ** 2

  export const isValidUploadLimitMiB = (value: unknown): value is number => (
    typeof value === 'number' && Number.isInteger(value) && value > 0
    && Number.isSafeInteger(value * bytesPerMiB)
  )

  export const totalSize = (content: Content): number => (
    content.files.reduce((total, file) => total + file.size, 0)
  )

  export const formatSize = (bytes: number): string => {
    const exact = `${bytes.toLocaleString()} B`
    if (bytes < 1024) return exact
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
    const unit = Math.min(Math.floor(Math.log2(bytes) / 10), units.length - 1)
    const scaled = (bytes / 1024 ** unit).toLocaleString(undefined, { maximumFractionDigits: 2 })
    return `${scaled} ${units[unit]} (${exact})`
  }

  export const create = (id: string, type: Type): Element => ({
    kind: 'asset', id, type, assetId: crypto.randomUUID(), content: null,
  })
}

export default Asset
