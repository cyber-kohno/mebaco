import { ExpressionReferenceRenamer } from '@system/model/reference/expression-renamer'
import DefinitionCatalog from '@system/model/element/definition-catalog'
import type MebacoElement from '@system/model/element/element'
import type SignatureDefinition from '@system/model/type-system/signature/signature-definition'
import type TypeExpression from '@system/model/type-system/type-expression'
import type ValueTypeDefinition from '@system/model/type-system/value-type-definition'
import TreeTransferCatalog from './tree-transfer-catalog'
import type TreeNode from '@system/model/tree/tree-node'

namespace TreeTransferIdentity {
  export type CopyResult = {
    node: TreeNode.Node
    nextNodeId: number
    nodeIds: ReadonlyMap<number, number>
  }

  type IdentityMaps = {
    definitionIds: Map<string, string>
    parameterIds: Map<string, string>
    propertyIds: Map<string, string>
    referenceIds: Map<string, string>
  }

  type RegisterIdentity = (kind: keyof IdentityMaps, id: string) => void

  export type ReusePair = { key: string; source: TreeNode.Node; destination: TreeNode.Node }

  type DefinitionContent = {
    element: MebacoElement.Element
    disabled: boolean
    children: readonly DefinitionContent[]
  }

  const createMaps = (): IdentityMaps => ({
    definitionIds: new Map(),
    parameterIds: new Map(),
    propertyIds: new Map(),
    referenceIds: new Map(),
  })

  const addFreshId = (
    map: Map<string, string>,
    id: string,
  ) => {
    if (!map.has(id)) map.set(id, crypto.randomUUID())
  }

  const collectTypeExpression = (
    expression: TypeExpression.Expression,
    register: RegisterIdentity,
  ) => {
    if (expression.type === 'array') {
      collectTypeExpression(expression.item, register)
      return
    }
    if (expression.type !== 'object') return
    expression.properties.forEach((property) => {
      register('propertyIds', property.propertyId)
      collectTypeExpression(property.valueType, register)
    })
  }

  const collectValueType = (
    definition: ValueTypeDefinition.Definition | null,
    register: RegisterIdentity,
  ) => {
    if (definition != null) collectTypeExpression(definition.valueType, register)
  }

  const collectSignature = (
    definition: SignatureDefinition.Definition,
    register: RegisterIdentity,
  ) => {
    definition.parameters.forEach((parameter) => {
      register('parameterIds', parameter.parameterId)
      collectTypeExpression(parameter.valueType, register)
    })
    collectValueType(definition.returnType, register)
  }

  const collectElementIdentities = (
    element: MebacoElement.Element,
    register: RegisterIdentity,
  ) => {
    const definitionId = DefinitionCatalog.getDefinitionId(element)
    if (definitionId != null) register('definitionIds', definitionId)

    switch (element.kind) {
      case 'style':
        element.bases.forEach((base) => register('referenceIds', base.referenceId))
        ;(element.animations ?? []).forEach((rule) => {
          rule.items.forEach((item) => register('referenceIds', item.referenceId))
        })
        break
      case 'object-type':
        element.properties.forEach((property) => {
          register('propertyIds', property.propertyId)
          collectTypeExpression(property.valueType, register)
        })
        break
      case 'signature-type':
        collectSignature(element, register)
        break
      case 'function':
        if (element.signature.mode === 'inline') {
          collectSignature(element.signature.definition, register)
        }
        break
      case 'variable':
      case 'constant':
        if (element.typeSetting.type === 'explicit') {
          collectTypeExpression(element.typeSetting.valueType, register)
        }
        break
      case 'promise':
        collectValueType(element.resultType, register)
        break
      case 'tag':
        element.styles.forEach((style) => register('referenceIds', style.referenceId))
        break
      case 'value-prop':
      case 'launch-argument':
      case 'state':
      case 'key-value':
        collectTypeExpression(element.valueType, register)
        break
    }
  }

  const collectIdentities = (
    node: TreeNode.Node,
    register: RegisterIdentity,
  ) => {
    collectElementIdentities(node.element, register)
    node.children.forEach((child) => collectIdentities(child, register))
  }

  const remapTypeExpression = (
    expression: TypeExpression.Expression,
    maps: IdentityMaps,
  ) => {
    if (expression.type === 'array') {
      remapTypeExpression(expression.item, maps)
      return
    }
    if (expression.type === 'reference') {
      expression.objectTypeIds = expression.objectTypeIds.map(
        (id) => maps.definitionIds.get(id) ?? id,
      )
      return
    }
    if (expression.type === 'named') {
      expression.namedTypeId = maps.definitionIds.get(expression.namedTypeId)
        ?? expression.namedTypeId
      return
    }
    if (expression.type !== 'object') return
    expression.properties.forEach((property) => {
      property.propertyId = maps.propertyIds.get(property.propertyId)
        ?? property.propertyId
      remapTypeExpression(property.valueType, maps)
    })
  }

  const remapValueType = (
    definition: ValueTypeDefinition.Definition | null,
    maps: IdentityMaps,
  ) => {
    if (definition != null) remapTypeExpression(definition.valueType, maps)
  }

  const remapSignature = (
    definition: SignatureDefinition.Definition,
    maps: IdentityMaps,
  ) => {
    definition.parameters.forEach((parameter) => {
      parameter.parameterId = maps.parameterIds.get(parameter.parameterId)
        ?? parameter.parameterId
      remapTypeExpression(parameter.valueType, maps)
    })
    remapValueType(definition.returnType, maps)
  }

  const cloneElement = (
    element: MebacoElement.Element,
    maps: IdentityMaps,
    { copiedName, forComparison = false }: { copiedName?: string; forComparison?: boolean } = {},
  ): MebacoElement.Element => {
    const clone = structuredClone(element)

    switch (clone.kind) {
      case 'bundle':
        if (copiedName != null) clone.id = copiedName
        if (!forComparison) {
          clone.bundleId = crypto.randomUUID()
          delete clone.revision
        }
        break
      case 'app':
        if (copiedName != null) clone.id = copiedName
        clone.appId = maps.definitionIds.get(clone.appId) ?? clone.appId
        break
      case 'entry':
        if (clone.componentId != null) {
          clone.componentId = maps.definitionIds.get(clone.componentId)
            ?? clone.componentId
        }
        clone.propBindings.forEach((binding) => {
          binding.propId = maps.definitionIds.get(binding.propId) ?? binding.propId
        })
        break
      case 'transitions':
        clone.appIds = clone.appIds.map((appId) => (
          maps.definitionIds.get(appId) ?? appId
        ))
        break
      case 'resource-imports':
        clone.resourceIds = clone.resourceIds.map((id) => maps.definitionIds.get(id) ?? id)
        break
      case 'storage-imports':
        clone.storageIds = clone.storageIds.map((id) => maps.definitionIds.get(id) ?? id)
        break
      case 'asset-imports':
        clone.assetIds = clone.assetIds.map((id) => maps.definitionIds.get(id) ?? id)
        break
      case 'directory-resource':
      case 'text-resource':
      case 'sqlite-resource':
        clone.resourceId = maps.definitionIds.get(clone.resourceId) ?? clone.resourceId
        break
      case 'asset':
        clone.assetId = maps.definitionIds.get(clone.assetId) ?? clone.assetId
        break
      case 'key-value':
        clone.storageId = maps.definitionIds.get(clone.storageId) ?? clone.storageId
        remapTypeExpression(clone.valueType, maps)
        break
      case 'launcher':
      case 'transition':
        if (clone.kind === 'launcher') clone.launcherId = maps.definitionIds.get(clone.launcherId) ?? clone.launcherId
        if (clone.appId != null) {
          clone.appId = maps.definitionIds.get(clone.appId) ?? clone.appId
        }
        clone.argumentBindings.forEach((binding) => {
          binding.propId = maps.definitionIds.get(binding.propId) ?? binding.propId
        })
        break
      case 'style':
        if (copiedName != null) clone.id = copiedName
        clone.styleId = maps.definitionIds.get(clone.styleId) ?? clone.styleId
        clone.bases.forEach((base) => {
          base.referenceId = maps.referenceIds.get(base.referenceId)
            ?? base.referenceId
          base.styleId = maps.definitionIds.get(base.styleId) ?? base.styleId
          base.arguments.forEach((argument) => {
            argument.parameterId = maps.definitionIds.get(argument.parameterId)
              ?? argument.parameterId
          })
        })
        ;(clone.animations ?? []).forEach((rule) => {
          rule.items.forEach((item) => {
            item.referenceId = maps.referenceIds.get(item.referenceId) ?? item.referenceId
            item.keyframesId = maps.definitionIds.get(item.keyframesId) ?? item.keyframesId
          })
        })
        break
      case 'style-param':
        clone.parameterId = maps.definitionIds.get(clone.parameterId)
          ?? clone.parameterId
        break
      case 'style-keyframes':
        clone.keyframesId = maps.definitionIds.get(clone.keyframesId)
          ?? clone.keyframesId
        clone.frames.forEach((frame, index) => {
          frame.frameId = forComparison ? String(index) : crypto.randomUUID()
        })
        break
      case 'tag':
        clone.styles.forEach((style) => {
          style.referenceId = maps.referenceIds.get(style.referenceId)
            ?? style.referenceId
          style.styleId = maps.definitionIds.get(style.styleId) ?? style.styleId
          style.arguments.forEach((argument) => {
            argument.parameterId = maps.definitionIds.get(argument.parameterId)
              ?? argument.parameterId
          })
        })
        break
      case 'component':
        if (copiedName != null) clone.id = copiedName
        clone.componentId = maps.definitionIds.get(clone.componentId)
          ?? clone.componentId
        break
      case 'component-use':
        if (clone.componentId != null) {
          clone.componentId = maps.definitionIds.get(clone.componentId)
            ?? clone.componentId
        }
        clone.propBindings.forEach((binding) => {
          binding.propId = maps.definitionIds.get(binding.propId) ?? binding.propId
        })
        break
      case 'slot':
      case 'slot-content':
        clone.slotId = maps.definitionIds.get(clone.slotId) ?? clone.slotId
        break
      case 'slot-use':
        clone.slotId = maps.definitionIds.get(clone.slotId) ?? clone.slotId
        clone.propBindings.forEach((binding) => {
          binding.propId = maps.definitionIds.get(binding.propId) ?? binding.propId
        })
        break
      case 'object-type':
        if (copiedName != null) clone.id = copiedName
        clone.typeId = maps.definitionIds.get(clone.typeId) ?? clone.typeId
        clone.baseObjectIds = clone.baseObjectIds.map(
          (id) => maps.definitionIds.get(id) ?? id,
        )
        clone.properties.forEach((property) => {
          property.propertyId = maps.propertyIds.get(property.propertyId)
            ?? property.propertyId
          remapTypeExpression(property.valueType, maps)
        })
        break
      case 'union-type':
        if (copiedName != null) clone.id = copiedName
        clone.typeId = maps.definitionIds.get(clone.typeId) ?? clone.typeId
        if (clone.definition.type === 'object') {
          clone.definition.objectTypeIds = clone.definition.objectTypeIds.map(
            (id) => maps.definitionIds.get(id) ?? id,
          )
        }
        break
      case 'signature-type':
        if (copiedName != null) clone.id = copiedName
        clone.typeId = maps.definitionIds.get(clone.typeId) ?? clone.typeId
        remapSignature(clone, maps)
        break
      case 'function':
        if (copiedName != null) clone.id = copiedName
        if (clone.signature.mode === 'inline') {
          remapSignature(clone.signature.definition, maps)
        } else {
          clone.signature.signatureTypeId = maps.definitionIds.get(
            clone.signature.signatureTypeId,
          ) ?? clone.signature.signatureTypeId
        }
        break
      case 'variable':
      case 'constant':
        if (clone.typeSetting.type === 'explicit') {
          remapTypeExpression(clone.typeSetting.valueType, maps)
        }
        break
      case 'promise':
        remapValueType(clone.resultType, maps)
        break
      case 'value-prop':
        clone.propId = maps.definitionIds.get(clone.propId) ?? clone.propId
        remapTypeExpression(clone.valueType, maps)
        break
      case 'launch-argument':
        clone.propId = maps.definitionIds.get(clone.propId) ?? clone.propId
        remapTypeExpression(clone.valueType, maps)
        break
      case 'state':
        if (copiedName != null) clone.id = copiedName
        remapTypeExpression(clone.valueType, maps)
        break
      case 'switch':
      case 'control-switch':
        if (clone.valueType.type === 'union') {
          clone.valueType.unionTypeId = maps.definitionIds.get(clone.valueType.unionTypeId)
            ?? clone.valueType.unionTypeId
        }
        break
    }
    return clone
  }

  const definitionContent = (node: TreeNode.Node, definitionIds: Map<string, string>): DefinitionContent => {
    const maps = { ...createMaps(), definitionIds }
    // Parameters, object properties and binding IDs are local to the element that stores them.
    collectElementIdentities(node.element, (kind, id) => {
      if (kind !== 'definitionIds' && !maps[kind].has(id)) maps[kind].set(id, String(maps[kind].size))
    })
    return {
      element: cloneElement(node.element, maps, { forComparison: true }),
      disabled: node.disabled === true,
      children: node.children.map((child) => definitionContent(child, definitionIds)),
    }
  }

  export const prepareReuse = (pairs: readonly ReusePair[]) => {
    const nodeIds = new Map<number, number>()
    const sourceIds = new Map<string, string>()
    const destinationIds = new Map<string, string>()
    const existingIds = new Map<string, string>()

    const pairNodes = (source: TreeNode.Node, destination: TreeNode.Node, key: string, path: readonly number[]) => {
      if (source.element.kind !== destination.element.kind) return
      nodeIds.set(source.id, destination.id)
      const sourceId = DefinitionCatalog.getDefinitionId(source.element)
      const destinationId = DefinitionCatalog.getDefinitionId(destination.element)
      if (sourceId != null && destinationId != null) {
        const token = `@definition:${JSON.stringify([key, path])}`
        if (sourceIds.has(sourceId) || destinationIds.has(destinationId)) {
          throw new Error(`${key}: ambiguous internal identity at ${path.join('.') || 'root'}.`)
        }
        sourceIds.set(sourceId, token)
        destinationIds.set(destinationId, token)
        existingIds.set(sourceId, destinationId)
      }

      source.children.forEach((child, index) => {
        const target = destination.children[index]
        if (target != null) pairNodes(child, target, key, [...path, index])
      })
    }

    // Build the correspondence first so references between shared declarations can be compared without recursion.
    pairs.forEach(({ key, source, destination }) => pairNodes(source, destination, key, []))
    return {
      nodeIds,
      definitionIds: existingIds,
      comparisons: pairs.map(({ key, source, destination }) => ({
        key,
        source: definitionContent(source, sourceIds),
        destination: definitionContent(destination, destinationIds),
      })),
    }
  }

  export const copy = (
    rootNode: TreeNode.Node,
    sourceNode: TreeNode.Node,
    copiedName: string | null,
    firstNodeId: number,
  ): CopyResult => {
    if (!TreeTransferCatalog.isTransferable(sourceNode.element)) {
      throw new Error(`Element '${sourceNode.element.kind}' cannot be copied.`)
    }
    const rename = copiedName == null ? null : { rootNode, sourceNode, name: copiedName }
    const copied = copyNodes([sourceNode], firstNodeId, rename)
    return { node: copied.nodes[0], nextNodeId: copied.nextNodeId, nodeIds: copied.nodeIds }
  }

  export const copyForest = (
    sourceNodes: readonly TreeNode.Node[],
    firstNodeId: number,
    existingDefinitionIds?: ReadonlyMap<string, string>,
  ) => copyNodes(sourceNodes, firstNodeId, null, existingDefinitionIds)

  const copyNodes = (
    sourceNodes: readonly TreeNode.Node[],
    firstNodeId: number,
    rename: { rootNode: TreeNode.Node; sourceNode: TreeNode.Node; name: string } | null,
    existingDefinitionIds?: ReadonlyMap<string, string>,
  ) => {
    const maps = { ...createMaps(), definitionIds: new Map(existingDefinitionIds) }
    sourceNodes.forEach((node) => collectIdentities(node, (kind, id) => addFreshId(maps[kind], id)))
    const nodeIds = new Map<number, number>()
    let nextNodeId = firstNodeId

    const cloneNode = (node: TreeNode.Node, isRoot = false): TreeNode.Node => {
      const nextId = nextNodeId++
      nodeIds.set(node.id, nextId)
      const sourceElement = rename?.sourceNode.element.kind === 'function'
        ? ExpressionReferenceRenamer.rewriteElementReferences(
            rename.rootNode,
            node.id,
            rename.sourceNode.id,
            rename.name,
          ).element
        : node.element
      return {
        id: nextId,
        element: cloneElement(sourceElement, maps, { copiedName: isRoot ? rename?.name : undefined }),
        isOpen: node.isOpen,
        disabled: node.disabled,
        children: node.children.map((child) => cloneNode(child)),
      }
    }

    return {
      nodes: sourceNodes.map((node) => cloneNode(node, true)),
      nextNodeId,
      nodeIds,
    }
  }
}

export default TreeTransferIdentity
