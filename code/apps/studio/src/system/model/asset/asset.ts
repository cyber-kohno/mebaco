namespace Asset {
  export type Kind = 'asset'
  export type Type = 'file' | 'directory'
  export type File = { path: string; hash: string; size: number }
  export type Content = { name: string; hash: string; files: File[]; directories: string[] }
  export type Element = { kind: Kind; assetId: string; id: string; type: Type; content: Content | null }

  export const create = (id: string, type: Type): Element => ({
    kind: 'asset', id, type, assetId: crypto.randomUUID(), content: null,
  })
}

export default Asset
