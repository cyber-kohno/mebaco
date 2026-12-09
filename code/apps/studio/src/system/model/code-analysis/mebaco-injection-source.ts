import type State from '@system/model/variable/state'
import StateScope from '@system/model/variable/state-scope'
import type TreeNode from '@system/model/tree/tree-node'
import type StyleParamElement from '@system/model/view/style/style-param'
import StyleParameterCatalog from '@system/model/view/style/style-parameter-catalog'
import MonacoInjection from './monaco-injection'
import TypeCatalog from '@system/model/type-system/type-catalog'
import TypeExpression from '@system/model/type-system/type-expression'
import type ValuePropElement from '@system/model/component/value-prop'
import ExpressionTypeInference from './expression-type-inference'
import ContentHost from '@system/model/element/content-host'
import FunctionScope from '@system/model/function/function-scope'
import ValueTypeDefinition from '@system/model/type-system/value-type-definition'
import type LaunchArgument from '@system/model/app/launch-argument'
import FunctionDefinition from '@system/model/function/function-definition'
import AppId from '@system/model/app/app-id'
import StyleLocalScope from '@system/model/view/style/style-local-scope'
import TransitionImportCatalog from '@system/model/app/import/transition-import-catalog'
import ResourceImportCatalog from '@system/model/app/import/resource-import-catalog'
import AssetImportCatalog from '@system/model/app/import/asset-import-catalog'
import SequentialVariableScope from '@system/model/variable/sequential-variable-scope'
import type DirectoryResource from '@system/model/resource/directory-resource'
import type TextResource from '@system/model/resource/text-resource'
import type SqliteResource from '@system/model/resource/sqlite-resource'
import StorageImportCatalog from '@system/model/app/import/storage-import-catalog'
import ConstantScope from '@system/model/declaration/constant-scope'
import Common from '@system/model/project/common'

namespace MebacoInjectionSource {
  export type CreateOptions = {
    includeTargetScope?: boolean
    eventType?: string
    includeObjectPropertyIdentityMarkers?: boolean
  }

  const findNode = (
    node: TreeNode.Node,
    nodeId: number,
  ): TreeNode.Node | null => {
    if (node.id === nodeId) return node

    for (const child of node.children) {
      const found = findNode(child, nodeId)
      if (found != null) return found
    }

    return null
  }

  const findPath = (
    node: TreeNode.Node,
    nodeId: number,
    path: TreeNode.Node[] = [],
  ): TreeNode.Node[] | null => {
    const nextPath = [...path, node]
    if (node.id === nodeId) return nextPath

    for (const child of node.children) {
      const found = findPath(child, nodeId, nextPath)
      if (found != null) return found
    }
    return null
  }

  /** Runtime consumers such as Style evaluation must enforce the same lexical `$var` names as verification. */
  export const collectVisibleVariableIds = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
    includeTargetScope = false,
  ): string[] => {
    const path = findPath(rootNode, targetNodeId) ?? []
    const ids = new Set<string>()

    path.forEach((node, index) => {
      const isTarget = index === path.length - 1
      const nextNode = path[index + 1]

      if (node.element.kind === 'promise-catch' && (!isTarget || includeTargetScope)) {
        ids.add(node.element.id)
      }
      if (node.element.kind === 'loop' && (!isTarget || includeTargetScope)) {
        if (node.element.mode === 'collection') ids.add(node.element.itemId)
        ids.add(node.element.indexId)
      }

      const retentionNode = ContentHost.getRetentionNode(node)
      const elementsNode = ContentHost.getElementsNode(node)
      if (retentionNode != null && nextNode === elementsNode) {
        SequentialVariableScope.collectDeclarations(retentionNode.children)
          .forEach(({ element }) => ids.add(element.id))
      }
      SequentialVariableScope.collectPrecedingDeclarations(
        node,
        nextNode,
        isTarget && includeTargetScope,
      ).forEach(({ element }) => ids.add(element.id))
    })

    return [...ids]
  }

  const findOwnerApp = (
    node: TreeNode.Node,
    targetNodeId: number,
    ownerAppNode: TreeNode.Node | null = null,
  ): TreeNode.Node | null => {
    const nextOwnerAppNode = node.element.kind === 'app'
      ? node
      : ownerAppNode

    if (node.id === targetNodeId) return nextOwnerAppNode

    for (const child of node.children) {
      const found = findOwnerApp(child, targetNodeId, nextOwnerAppNode)
      if (found != null) return found
    }

    return null
  }

  const findOwnerComponent = (
    node: TreeNode.Node,
    targetNodeId: number,
    ownerComponentNode: TreeNode.Node | null = null,
  ): TreeNode.Node | null => {
    const nextOwnerComponentNode = node.element.kind === 'component'
      ? node
      : ownerComponentNode

    if (node.id === targetNodeId) return nextOwnerComponentNode

    for (const child of node.children) {
      const found = findOwnerComponent(child, targetNodeId, nextOwnerComponentNode)
      if (found != null) return found
    }

    return null
  }

  const getLaunchArguments = (
    ownerAppNode: TreeNode.Node | null,
  ): LaunchArgument.Element[] => {
    const argumentsNode = ownerAppNode?.children
      .find((child) => child.element.kind === 'launch-options')
      ?.children.find((child) => child.element.kind === 'launch-arguments')
    return argumentsNode?.children
      .map((child) => child.element)
      .filter((element): element is LaunchArgument.Element => element.kind === 'launch-argument')
      ?? []
  }

  const collectScopedStates = (
    targetNode: TreeNode.Node | null,
    rootNode: TreeNode.Node,
  ): State.Element[] => targetNode == null
    ? []
    : StateScope.collectVisible(rootNode, targetNode.id)
        .map((entry) => entry.element)

  const getValueType = (
    state: Pick<State.Element, 'valueType' | 'nullable'>,
    rootNode: TreeNode.Node,
  ): string => `${TypeExpression.getTypeText(
    state.valueType,
    (typeId) => TypeCatalog.resolveTypeScriptName(rootNode, typeId),
  )}${state.nullable ? ' | null' : ''}`

  const createStateDeclaration = (
    states: readonly State.Element[],
    rootNode: TreeNode.Node,
    readonlyState: boolean,
  ): string | null => {
    if (states.length === 0) return null

    const fields = states
      .map((state) => `  ${state.id}: ${getValueType(state, rootNode)};`)
      .join('\n')

    const value = ['{', fields, '}'].join('\n')
    return readonlyState
      ? [
          'type $MebacoDeepReadonly<T> =',
          '  T extends (...args: never[]) => unknown ? T :',
          '  T extends readonly (infer Item)[] ? readonly $MebacoDeepReadonly<Item>[] :',
          '  T extends object ? { readonly [Key in keyof T]: $MebacoDeepReadonly<T[Key]> } : T;',
          `declare var $state: $MebacoDeepReadonly<${value}>;`,
        ].join('\n')
      : `declare var $state: ${value};`
  }

  const usesReadonlyState = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
  ): boolean => {
    const path = findPath(rootNode, targetNodeId) ?? []
    const inRetention = path.some((node) => node.element.kind === 'retention')
    const inFunction = path.some((node) => node.element.kind === 'function')
    return inRetention && !inFunction
  }

  const createConstantDeclaration = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
    baseDeclarations: readonly string[],
  ): string | null => {
    const fields = new Map<string, string>()
    const createDeclaration = () => fields.size === 0
      ? ''
      : [
          'declare var $const: {',
          ...[...fields].map(([id, typeText]) => `  readonly ${id}: ${typeText};`),
          '};',
        ].join('\n')

    ConstantScope.collectVisible(rootNode, targetNodeId).forEach((entry) => {
      let typeText: string
      if (entry.element.typeSetting.type === 'explicit') {
        typeText = `${TypeExpression.getTypeText(
          entry.element.typeSetting.valueType,
          (id) => TypeCatalog.resolveTypeScriptName(rootNode, id),
        )}${entry.element.typeSetting.nullable ? ' | null' : ''}`
      } else {
        const inferred = ExpressionTypeInference.inferType(
          [...baseDeclarations, createDeclaration()].join('\n'),
          entry.element.source,
          false,
          false,
        )
        typeText = inferred.ok ? inferred.typeText : 'unknown'
      }
      fields.set(entry.element.id, typeText)
    })

    const declaration = createDeclaration()
    return declaration.length === 0 ? null : declaration
  }

  const createLaunchDeclaration = (
    argumentsList: readonly LaunchArgument.Element[],
    rootNode: TreeNode.Node,
  ): string | null => {
    if (argumentsList.length === 0) return null
    const fields = argumentsList.map((argument) => `  ${argument.id}: ${getValueType(argument, rootNode)};`)
    return ['declare var $launch: {', ...fields, '};'].join('\n')
  }

  const createTransitionDeclaration = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
  ): string | null => {
    const ownerAppNode = findOwnerApp(rootNode, targetNodeId)
    const targetApps = ownerAppNode == null
      ? []
      : TransitionImportCatalog.getImportedApps(rootNode, ownerAppNode)
    if (targetApps.length === 0) return null

    const accessors = new Set<string>()
    const methods = targetApps.map((appNode) => {
      const appId = appNode.element.kind === 'app' ? appNode.element.id : ''
      const accessor = AppId.toTransitionAccessor(appId)
      if (accessors.has(accessor)) {
        throw new Error(`Duplicate transition accessor '${accessor}'.`)
      }
      accessors.add(accessor)
      const launchArguments = getLaunchArguments(appNode)
      const fields = launchArguments.map((argument) => (
        `    ${argument.id}${argument.defaultValue != null || argument.nullable ? '?' : ''}: ${getValueType(argument, rootNode)};`
      ))
      if (fields.length === 0) return `  ${accessor}(): void;`
      const launchValuesType = ['{', ...fields, '  }'].join('\n')
      const optional = launchArguments.every((argument) => (
        argument.defaultValue != null || argument.nullable
      ))
      return `  ${accessor}(launchValues${optional ? '?' : ''}: ${launchValuesType}): void;`
    })

    return ['declare var $transition: {', ...methods, '};'].join('\n')
  }

  type ResourceElement =
    | DirectoryResource.Element
    | TextResource.Element
    | SqliteResource.Element

  const getTextResourceType = (
    access: 'read' | 'read-write',
  ): string => access === 'read-write'
    ? '$MebacoWritableTextResource'
    : '$MebacoReadonlyTextResource'

  const getSqliteResourceType = (
    access: 'read' | 'read-write',
  ): string => access === 'read-write'
    ? '$MebacoWritableSqliteResource'
    : '$MebacoReadonlySqliteResource'

  const createDirectoryResourceType = (
    resource: DirectoryResource.Element,
  ): string => {
    const methods = [
      '    exists(relativePath: string): Promise<boolean>;',
      '    list(relativePath?: string): Promise<$MebacoDirectoryEntry[]>;',
      '    glob(pattern: string): Promise<$MebacoDirectoryEntry[]>;',
    ]

    if (resource.permissions.access === 'read-write') {
      methods.push(
        '    renameFile(sourceRelativePath: string, destinationRelativePath: string): Promise<void>;',
        '    copyFile(sourceRelativePath: string, destinationRelativePath: string): Promise<void>;',
        '    createDir(relativePath: string): Promise<void>;',
        '    createFile(relativePath: string): Promise<void>;',
      )
      if (resource.permissions.deleteFile) {
        methods.push('    deleteFile(relativePath: string): Promise<void>;')
      }
    }

    if (resource.permissions.text != null) {
      methods.push(
        `    text(relativePath: string): ${getTextResourceType(resource.permissions.text.access)};`,
      )
    }
    if (resource.permissions.sqlite != null) {
      methods.push(`    sqlite(relativePath: string): ${getSqliteResourceType(resource.permissions.sqlite.access)};`)
    }

    return ['  {', ...methods, '  }'].join('\n')
  }

  const createResourceDeclaration = (
    resources: readonly ResourceElement[],
  ): string | null => {
    if (resources.length === 0) return null

    const fields = resources.map((resource) => {
      switch (resource.kind) {
        case 'directory-resource':
          return `  ${resource.id}: ${createDirectoryResourceType(resource)};`
        case 'text-resource':
          return `  ${resource.id}: ${getTextResourceType(resource.access)};`
        case 'sqlite-resource':
          return `  ${resource.id}: ${getSqliteResourceType(resource.access)};`
      }
    })

    return [
      "type $MebacoTextEncoding = 'utf8';",
      'type $MebacoDirectoryEntry = {',
      '  readonly name: string;',
      '  readonly relativePath: string;',
      "  readonly kind: 'file' | 'directory';",
      '};',
      'interface $MebacoReadonlyTextResource {',
      '  read(encoding?: $MebacoTextEncoding): Promise<string>;',
      '}',
      'interface $MebacoWritableTextResource extends $MebacoReadonlyTextResource {',
      '  write(text: string, encoding?: $MebacoTextEncoding): Promise<void>;',
      '}',
      'type $MebacoSqliteValue = null | string | number | Uint8Array;',
      'type $MebacoSqliteParameters = readonly $MebacoSqliteValue[];',
      'type $MebacoSqliteRow = Readonly<Record<string, $MebacoSqliteValue>>;',
      'type $MebacoSqliteExecuteResult = { readonly changes: number; readonly lastInsertRowId: number };',
      'interface $MebacoReadonlySqliteResource {',
      '  open(): Promise<{}>;',
      '  query<Row extends Readonly<Record<string, unknown>> = $MebacoSqliteRow>(sql: string, parameters?: $MebacoSqliteParameters): Promise<Row[]>;',
      '}',
      'interface $MebacoSqliteTransaction {',
      '  query<Row extends Readonly<Record<string, unknown>> = $MebacoSqliteRow>(sql: string, parameters?: $MebacoSqliteParameters): Promise<Row[]>;',
      '  execute(sql: string, parameters?: $MebacoSqliteParameters): Promise<$MebacoSqliteExecuteResult>;',
      '  rollback(): void;',
      '}',
      'interface $MebacoWritableSqliteResource extends $MebacoReadonlySqliteResource {',
      '  execute(sql: string, parameters?: $MebacoSqliteParameters): Promise<$MebacoSqliteExecuteResult>;',
      '  transaction<Result>(callback: (transaction: $MebacoSqliteTransaction) => Promise<Result>): Promise<Result>;',
      '}',
      'declare var $resource: {',
      ...fields,
      '};',
    ].join('\n')
  }

  const createLogDeclaration = (): string => [
    'declare var $log: {',
    '  debug(...values: unknown[]): void;',
    '  info(...values: unknown[]): void;',
    '  warn(...values: unknown[]): void;',
    '  error(...values: unknown[]): void;',
    '};',
  ].join('\n')

  const createStorageDeclaration = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
  ): string | null => {
    const ownerApp = ResourceImportCatalog.findOwnerApp(rootNode, targetNodeId)
    if (ownerApp == null) return null
    const fields = StorageImportCatalog.getImported(rootNode, ownerApp).map((item) => {
      const typeText = getValueType(item.element, rootNode)
      return [
        `  ${item.element.id}: {`,
        `    get(): Promise<${typeText}>;`,
        `    set(value: ${typeText}): Promise<void>;`,
        '  };',
      ].join('\n')
    })
    return fields.length === 0 ? null : [
      'declare var $storage: {',
      '  keyValue: {',
      ...fields.map((field) => field.split('\n').map((line) => `  ${line}`).join('\n')),
      '  };',
      '};',
    ].join('\n')
  }

  const collectValueProps = (
    componentNode: TreeNode.Node | null,
  ): ValuePropElement.Element[] => (
    componentNode?.children
      .find((child) => child.element.kind === 'props')
      ?.children
      .map((child) => child.element)
      .filter((element): element is ValuePropElement.Element => element.kind === 'value-prop')
    ?? []
  )

  const createPropsDeclaration = (
    props: readonly ValuePropElement.Element[],
    rootNode: TreeNode.Node,
  ): string | null => {
    if (props.length === 0) return null

    const fields = props
      .map((prop) => {
        const typeText = TypeExpression.getTypeText(
          prop.valueType,
          (typeId) => TypeCatalog.resolveTypeScriptName(rootNode, typeId),
        )
        return `  ${prop.id}: ${typeText}${prop.nullable ? ' | null' : ''};`
      })
      .join('\n')

    return [
      'declare var $props: {',
      fields,
      '};',
    ].join('\n')
  }

  const collectStyleParameters = (
    rootNode: TreeNode.Node,
    node: TreeNode.Node | null,
  ): Array<Pick<StyleParamElement.Element, 'id' | 'valueType'>> => {
    if (node == null) return []
    const styleNode = StyleLocalScope.findOwnerStyle(rootNode, node.id)
    if (styleNode?.element.kind !== 'style') return []

    return StyleParameterCatalog.createCatalog(rootNode)
      .resolve(styleNode.element.styleId)
      .parameters
      .map((parameter) => ({
        id: parameter.id,
        valueType: parameter.valueType,
      }))
  }

  const createStyleParameterDeclaration = (
    parameters: readonly Pick<StyleParamElement.Element, 'id' | 'valueType'>[],
  ): string | null => {
    if (parameters.length === 0) return null

    const fields = parameters
      .map((parameter) => (
        `  ${parameter.id}: ${parameter.valueType === 'color' ? 'string' : parameter.valueType};`
      ))
      .join('\n')

    return [
      'declare var $param: {',
      fields,
      '};',
    ].join('\n')
  }

  const getFunctionValueTypeText = (
    rootNode: TreeNode.Node,
    valueType: TypeExpression.Expression,
    nullable: boolean,
  ): string => `${TypeExpression.getTypeText(
    valueType,
    (typeId) => TypeCatalog.resolveTypeScriptName(rootNode, typeId),
  )}${nullable ? ' | null' : ''}`

  const createArgumentsDeclaration = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
  ): string | null => {
    const owner = FunctionScope.findOwnerFunction(rootNode, targetNodeId)
    if (owner == null) return null
    const fields = FunctionScope.getArguments(rootNode, owner.node).map((argument) => (
      `  ${argument.id}: ${getFunctionValueTypeText(
        rootNode,
        argument.valueType,
        argument.nullable,
      )};`
    ))
    if (fields.length === 0) return null
    return [
      'declare var $args: {',
      ...fields,
      '};',
    ].join('\n')
  }

  const createFunctionsDeclaration = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
  ): string | null => {
    const fields = FunctionScope.collectVisibleFunctions(rootNode, targetNodeId)
      .map((entry) => {
        const parameters = FunctionScope.getArguments(rootNode, entry.node)
          .map((argument) => `${argument.id}: ${getFunctionValueTypeText(
            rootNode,
            argument.valueType,
            argument.nullable,
          )}`)
          .join(', ')
        const resolvedReturnTypeDefinition = FunctionDefinition.getReturnType(rootNode, entry.element)
        const resolvedReturnType = resolvedReturnTypeDefinition == null
          ? 'void'
          : ValueTypeDefinition.getTypeText(
              resolvedReturnTypeDefinition,
              (typeId) => TypeCatalog.resolveTypeScriptName(rootNode, typeId),
            )
        const returnType = FunctionDefinition.getAsync(rootNode, entry.element)
          ? `Promise<${resolvedReturnType}>`
          : resolvedReturnType
        return `  ${entry.element.id}(${parameters}): ${returnType};`
      })

    return fields.length === 0
      ? null
      : ['declare var $fn: {', ...fields, '};'].join('\n')
  }

  const createVariableDeclaration = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
    includeTargetScope: boolean,
    baseDeclarations: readonly string[],
  ): string | null => {
    const path = findPath(rootNode, targetNodeId) ?? []
    const fields = new Map<string, { typeText: string; readonly: boolean }>()

    const createDeclaration = () => {
      if (fields.size === 0) return ''
      return [
        'declare var $var: {',
        '  [key: string]: unknown;',
        ...[...fields].map(([id, field]) => (
          `  ${field.readonly ? 'readonly ' : ''}${id}: ${field.typeText};`
        )),
        '};',
      ].join('\n')
    }

    const addVariable = (node: TreeNode.Node) => {
      if (node.element.kind !== 'variable') return
      let typeText: string
      if (node.element.typeSetting.type === 'explicit') {
        typeText = `${TypeExpression.getTypeText(
          node.element.typeSetting.valueType,
          (id) => TypeCatalog.resolveTypeScriptName(rootNode, id),
        )}${node.element.typeSetting.nullable ? ' | null' : ''}`
      } else {
        const owner = FunctionScope.findOwnerFunction(rootNode, node.id)
        const allowAwait = owner != null
          && FunctionDefinition.getAsync(rootNode, owner.element)
        const inferredType = ExpressionTypeInference.inferType(
          [...baseDeclarations, createDeclaration()].join('\n'),
          node.element.source,
          node.element.binding === 'let',
          allowAwait,
        )
        typeText = inferredType.ok ? inferredType.typeText : 'unknown'
      }
      fields.set(node.element.id, {
        typeText,
        readonly: node.element.binding === 'const',
      })
    }

    path.forEach((node, index) => {
      const isTarget = index === path.length - 1
      const nextNode = path[index + 1]

      if (
        node.element.kind === 'promise'
        && nextNode?.element.kind === 'promise-then'
        && node.element.resultType != null
      ) {
        fields.set(node.element.id, {
          typeText: ValueTypeDefinition.getTypeText(
            node.element.resultType,
            (id) => TypeCatalog.resolveTypeScriptName(rootNode, id),
          ),
          readonly: true,
        })
      }
      if (
        node.element.kind === 'promise-catch'
        && (!isTarget || includeTargetScope)
      ) {
        fields.set(node.element.id, { typeText: 'unknown', readonly: true })
      }

      if (node.element.kind === 'loop' && (!isTarget || includeTargetScope)) {
        if (node.element.mode === 'collection') {
          const inferred = ExpressionTypeInference.inferArrayItem(
            [...baseDeclarations, createDeclaration()].join('\n'),
            node.element.collectionSource,
          )
          fields.set(node.element.itemId, {
            typeText: inferred.ok ? inferred.itemTypeText : 'unknown',
            readonly: true,
          })
        }
        fields.set(node.element.indexId, { typeText: 'number', readonly: true })
      }

      const retentionNode = ContentHost.getRetentionNode(node)
      const elementsNode = ContentHost.getElementsNode(node)
      if (retentionNode != null && nextNode === elementsNode) {
        SequentialVariableScope.collectDeclarations(retentionNode.children)
          .forEach(({ node: variableNode }) => addVariable(variableNode))
      }
      SequentialVariableScope.collectPrecedingDeclarations(
        node,
        nextNode,
        isTarget && includeTargetScope,
      ).forEach(({ node: variableNode }) => addVariable(variableNode))
    })

    return fields.size === 0 ? null : createDeclaration()
  }

  const createStyleLocalDeclaration = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
    includeTargetScope: boolean,
    baseDeclarations: readonly string[],
  ): string | null => {
    const fields = new Map<string, { typeText: string; readonly: boolean }>()
    const createDeclaration = () => {
      if (fields.size === 0) return ''
      return [
        'declare var $local: {',
        ...[...fields].map(([id, field]) => (
          `  ${field.readonly ? 'readonly ' : ''}${id}: ${field.typeText};`
        )),
        '};',
      ].join('\n')
    }

    StyleLocalScope.collectVisible(rootNode, targetNodeId, includeTargetScope)
      .forEach(({ element }) => {
        let typeText: string
        if (element.typeSetting.type === 'explicit') {
          typeText = `${TypeExpression.getTypeText(
            element.typeSetting.valueType,
            (id) => TypeCatalog.resolveTypeScriptName(rootNode, id),
          )}${element.typeSetting.nullable ? ' | null' : ''}`
        } else {
          const inferred = ExpressionTypeInference.inferType(
            [...baseDeclarations, createDeclaration()].join('\n'),
            element.source,
            false,
          )
          typeText = inferred.ok ? inferred.typeText : 'unknown'
        }
        fields.set(element.id, {
          typeText,
          readonly: true,
        })
      })

    return fields.size === 0 ? null : createDeclaration()
  }

  export const createForNodeWithOptions = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
    mode: MonacoInjection.Mode,
    options: CreateOptions = {},
  ): string => {
    const targetNode = findNode(rootNode, targetNodeId)
    const ownerComponentNode = targetNode == null
      ? null
      : findOwnerComponent(rootNode, targetNode.id)
    const typeDeclarations = TypeCatalog.createTypeScriptDeclarations(
      rootNode,
      targetNodeId,
      {
        includeObjectPropertyIdentityMarkers:
          options.includeObjectPropertyIdentityMarkers === true,
      },
    )
    const stateDeclaration = createStateDeclaration(
      collectScopedStates(targetNode, rootNode),
      rootNode,
      usesReadonlyState(rootNode, targetNodeId),
    )
    const constantDeclaration = createConstantDeclaration(
      rootNode,
      targetNodeId,
      [typeDeclarations],
    )
    const launchDeclaration = createLaunchDeclaration(
      getLaunchArguments(findOwnerApp(rootNode, targetNodeId)),
      rootNode,
    )
    const transitionDeclaration = createTransitionDeclaration(rootNode, targetNodeId)
    const styleParameterDeclaration = createStyleParameterDeclaration(
      collectStyleParameters(rootNode, targetNode),
    )
    const supportsScriptApis = mode === 'action' || mode === 'code'
    const allowsAppImports = !Common.isDeclarationNode(rootNode, targetNodeId)
    const resources = supportsScriptApis && allowsAppImports
      ? ResourceImportCatalog.getVisibleResources(rootNode, targetNodeId).map(({ element }) => element)
      : []
    const directoryResourceIds = resources
      .filter((resource) => resource.kind === 'directory-resource')
      .map((resource) => JSON.stringify(resource.id))
    const assets = allowsAppImports
      ? AssetImportCatalog.getVisible(rootNode, targetNodeId).map(({ element }) => element)
      : []
    const folderAssetIds = assets.filter((asset) => asset.type === 'directory').map((asset) => JSON.stringify(asset.id))
    const assetDeclaration = allowsAppImports ? [
      'declare var $asset: {',
      ...assets.filter((asset) => asset.type === 'file').map((asset) => (
        `  readonly ${JSON.stringify(asset.id)}: { readonly url: string; readText(encoding?: string): Promise<string> };`
      )),
      '};',
    ].join('\n') : null
    const declarations: Array<string | null> = [
      typeDeclarations,
      constantDeclaration,
      ...(targetNode?.element.kind === 'constant' ? [] : [
        launchDeclaration,
        stateDeclaration,
        styleParameterDeclaration,
        createPropsDeclaration(collectValueProps(ownerComponentNode), rootNode),
        mode === 'code' ? null : createArgumentsDeclaration(rootNode, targetNodeId),
        createFunctionsDeclaration(rootNode, targetNodeId),
        createResourceDeclaration(resources),
        assetDeclaration,
        supportsScriptApis
          ? [
              'type MebacoHttpRequest = { method: string; path: string; params: Partial<Record<string, string>>; query: Partial<Record<string, string[]>>; headers: Partial<Record<string, string[]>>; body: unknown };',
              'type MebacoHttpResponse = { status: number; headers?: Record<string, string>; body?: unknown };',
              'type MebacoHttpRoute = { method: string; path: string; handler: (request: MebacoHttpRequest) => MebacoHttpResponse | Promise<MebacoHttpResponse> };',
              `type MebacoHttpDirectoryResourceId = ${directoryResourceIds.join(' | ') || 'never'};`,
              `type MebacoHttpFolderAssetId = ${folderAssetIds.join(' | ') || 'never'};`,
              'type MebacoHttpStaticSource = { resourceId: MebacoHttpDirectoryResourceId; assetId?: never; path: string } | { assetId: MebacoHttpFolderAssetId; resourceId?: never; path: string };',
              'type MebacoHttpOptions = ({ routes: readonly [MebacoHttpRoute, ...MebacoHttpRoute[]]; staticSource?: MebacoHttpStaticSource } | { staticSource: MebacoHttpStaticSource; routes?: readonly MebacoHttpRoute[] }) & { auth?: "required" | "none"; cors?: { allowedOrigins: readonly string[] } };',
              'type MebacoHostEdge = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k" | "l" | "m" | "n" | "o" | "p" | "q" | "r" | "s" | "t" | "u" | "v" | "w" | "x" | "y" | "z" | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";',
              'type MebacoHostTail<S extends string, N extends readonly unknown[] = [0]> = S extends "" ? true : N["length"] extends 63 ? false : S extends `${infer C}${infer Tail}` ? C extends MebacoHostEdge | "-" ? Tail extends "" ? C extends MebacoHostEdge ? true : false : MebacoHostTail<Tail, [...N, 0]> : false : false;',
              'type MebacoHostLabel<S extends string> = string extends S ? string : S extends `xn--${string}` ? never : S extends `${infer C}${infer Tail}` ? C extends MebacoHostEdge ? MebacoHostTail<Tail> extends true ? S : never : never : never;',
              'declare var $httpServer: {',
              '  start<H extends string>(port: number, options: MebacoHttpOptions & { hostLabel?: H & MebacoHostLabel<H> }): Promise<{ baseUrl: string }>;',
              '  status(port: number): Promise<{ state: "listening" | "stopping" | "stopped"; baseUrl: string | null }>;',
              '  stop(port: number): Promise<void>;',
              '  issueToken(port: number, options?: { expiresInSeconds?: number }): Promise<{ tokenId: string; token: string; expiresAt: string }>;',
              '  tokenStatus(port: number, tokenId: string): Promise<{ state: "active" | "expired" | "revoked" | "unknown"; remainingSeconds: number }>;',
              '  revokeToken(port: number, tokenId: string): Promise<void>;',
              '};',
            ].join('\n')
          : null,
        mode === 'action' || mode === 'code'
          ? createStorageDeclaration(rootNode, targetNodeId)
          : null,
        mode === 'action' || mode === 'code'
          ? createLogDeclaration()
          : null,
        mode === 'action' ? transitionDeclaration : null,
        mode === 'action'
          ? 'declare var $invalidate: (partialKey: string) => void;'
          : null,
        mode === 'action'
          ? [
              'declare var $system: {',
              '  getRef(refKey: string): HTMLElement | null;',
              ...(options.eventType != null
                ? ['  afterRender(callback: () => void): () => void;']
                : []),
              '};',
            ].join('\n')
          : null,
        mode === 'action'
          && (targetNode?.element.kind === 'effect' || targetNode?.element.kind === 'effects')
          ? [
              'declare var $effect: {',
              '  readonly signal: AbortSignal;',
              '};',
            ].join('\n')
          : null,
      ]),
    ]

    const availableDeclarations = declarations.filter(
      (declaration): declaration is string => declaration != null && declaration.length > 0,
    )

    const variableDeclaration = createVariableDeclaration(
      rootNode,
      targetNodeId,
      options.includeTargetScope === true,
      availableDeclarations,
    )
    if (variableDeclaration != null) availableDeclarations.push(variableDeclaration)

    const styleLocalDeclaration = createStyleLocalDeclaration(
      rootNode,
      targetNodeId,
      options.includeTargetScope === true,
      availableDeclarations,
    )
    if (styleLocalDeclaration != null) availableDeclarations.push(styleLocalDeclaration)

    if (mode === 'action' && options.eventType != null) {
      availableDeclarations.push(`declare var $event: ${options.eventType};`)
    }

    return availableDeclarations.join('\n')
  }

  export const createForNode = (
    rootNode: TreeNode.Node,
    targetNodeId: number,
    mode: MonacoInjection.Mode,
    includeTargetScope = false,
    eventType?: string,
  ): string => createForNodeWithOptions(rootNode, targetNodeId, mode, {
    includeTargetScope,
    eventType,
  })
}

export default MebacoInjectionSource
