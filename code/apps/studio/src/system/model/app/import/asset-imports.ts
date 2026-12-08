namespace AssetImports {
  export type Kind = 'asset-imports'
  export type Element = { kind: Kind; assetIds: string[] }
  export const create = (): Element => ({ kind: 'asset-imports', assetIds: [] })
}

export default AssetImports
