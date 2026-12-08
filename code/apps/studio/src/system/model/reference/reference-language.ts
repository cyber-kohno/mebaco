namespace ReferenceLanguage {
  export type Kind =
    | 'app'
    | 'component'
    | 'constant'
    | 'function'
    | 'function-parameter'
    | 'launch-argument'
    | 'launcher'
    | 'object-type'
    | 'signature-type'
    | 'slot'
    | 'state'
    | 'style'
    | 'style-keyframes'
    | 'style-param'
    | 'union-type'
    | 'value-prop'
    | 'variable'
    | 'directory-resource'
    | 'text-resource'
    | 'sqlite-resource'
    | 'key-value'
    | 'asset'

  const resourceKinds = ['directory-resource', 'text-resource', 'sqlite-resource'] as const
  export const httpStaticResourceRoot = '$httpServer.start.staticSource.resourceId'
  export const httpStaticAssetRoot = '$httpServer.start.staticSource.assetId'

  export const structuralFields: Readonly<Record<string, readonly Kind[]>> = {
    appId: ['app'],
    appIds: ['app'],
    launcherId: ['launcher'],
    launcherIds: ['launcher'],
    componentId: ['component'],
    functionId: ['function'],
    propId: ['launch-argument', 'value-prop'],
    slotId: ['slot'],
    styleId: ['style'],
    keyframesId: ['style-keyframes'],
    parameterId: ['style-param'],
    namedTypeId: ['object-type', 'union-type', 'signature-type'],
    unionTypeId: ['union-type'],
    signatureTypeId: ['signature-type'],
    baseObjectId: ['object-type'],
    baseObjectIds: ['object-type'],
    resourceId: resourceKinds,
    resourceIds: resourceKinds,
    assetIds: ['asset'],
    storageIds: ['key-value'],
    objectTypeId: ['object-type'],
    objectTypeIds: ['object-type'],
  }

  export const expressionRoots: Readonly<Record<string, readonly Kind[]>> = {
    $args: ['function-parameter'],
    $const: ['constant'],
    $fn: ['function'],
    $launch: ['launch-argument'],
    $local: ['variable'],
    $param: ['style-param'],
    $props: ['value-prop'],
    $resource: resourceKinds,
    $asset: ['asset'],
    [httpStaticResourceRoot]: ['directory-resource'],
    [httpStaticAssetRoot]: ['asset'],
    $state: ['state'],
    '$storage.keyValue': ['key-value'],
    $transition: ['app'],
    $type: ['object-type', 'union-type', 'signature-type'],
    $var: ['variable'],
  }

  export const isExpressionRoot = (value: string): boolean => (
    expressionRoots[value] != null
  )
}

export default ReferenceLanguage
