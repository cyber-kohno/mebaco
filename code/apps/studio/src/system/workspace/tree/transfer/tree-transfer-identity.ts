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
    maps: IdentityMaps,
  ) => {
    if (expression.type === 'array') {
      collectTypeExpression(expression.item, maps)
      return
    }
    if (expression.type !== 'object') return
    expression.properties.forEach((property) => {
      addFreshId(maps.propertyIds, property.propertyId)
      collectTypeExpression(property.valueType, maps)
    })
  }

  const collectValueType = (
    definition: ValueTypeDefinition.Definition | null,
    maps: IdentityMaps,
  ) => {
    if (definition != null) collectTypeExpression(definition.valueType, maps)
  }

  const collectSignature = (
    definition: SignatureDefinition.Definition,
    maps: IdentityMaps,
  ) => {
    definition.parameters.forEach((parameter) => {
      addFreshId(maps.parameterIds, parameter.parameterId)
      collectTypeExpression(parameter.valueType, maps)
    })
    collectValueType(definition.returnType, maps)
  }

  const collectElementIdentities = (
    element: MebacoElement.Element,
    maps: IdentityMaps,
  ) => {
    const definitionId = DefinitionCatalog.getDefinitionId(element)
    if (definitionId != null) addFreshId(maps.definitionIds, definitionId)

    switch (element.kind) {
      case 'style':
        element.bases.forEach((base) => addFreshId(maps.referenceIds, base.referenceId))
        ;(element.animations ?? []).forEach((rule) => {
          rule.items.forEach((item) => addFreshId(maps.referenceIds, item.referenceId))
        })
        break
      case 'object-type':
        element.properties.forEach((property) => {
          addFreshId(maps.propertyIds, property.propertyId)
          collectTypeExpression(property.valueType, maps)
        })
        break
      case 'signature-type':
        collectSignature(element, maps)
        break
      case 'function':
        if (element.signature.mode === 'inline') {
          collectSignature(element.signature.definition, maps)
        }
        break
      case 'variable':
      case 'constant':
        if (element.typeSetting.type === 'explicit') {
          collectTypeExpression(element.typeSetting.valueType, maps)
        }
        break
      case 'promise':
        collectValueType(element.resultType, maps)
        break
      case 'tag':
        element.styles.forEach((style) => addFreshId(maps.referenceIds, style.referenceId))
        break
      case 'value-prop':
      case 'launch-argument':
      case 'state':
      case 'key-value':
        collectTypeExpression(element.valueType, maps)
        break
    }
  }

  const collectIdentities = (
    node: TreeNode.Node,
    maps: IdentityMaps,
  ) => {
    collectElementIdentities(node.element, maps)
    node.children.forEach((child) => collectIdentities(child, maps))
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
    copiedName: string | null,
    maps: IdentityMaps,
    isRoot: boolean,
  ): MebacoElement.Element => {
    const clone = structuredClone(element)

    switch (clone.kind) {
      case 'bundle':
        if (isRoot && copiedName != null) clone.id = copiedName
        clone.bundleId = crypto.randomUUID()
        delete clone.revision
        break
      case 'app':
        if (isRoot && copiedName != null) clone.id = copiedName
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
        if (isRoot && copiedName != null) clone.id = copiedName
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
        clone.frames.forEach((frame) => {
          frame.frameId = crypto.randomUUID()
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
        if (isRoot && copiedName != null) clone.id = copiedName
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
        if (isRoot && copiedName != null) clone.id = copiedName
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
        if (isRoot && copiedName != null) clone.id = copiedName
        clone.typeId = maps.definitionIds.get(clone.typeId) ?? clone.typeId
        if (clone.definition.type === 'object') {
          clone.definition.objectTypeIds = clone.definition.objectTypeIds.map(
            (id) => maps.definitionIds.get(id) ?? id,
          )
        }
        break
      case 'signature-type':
        if (isRoot && copiedName != null) clone.id = copiedName
        clone.typeId = maps.definitionIds.get(clone.typeId) ?? clone.typeId
        remapSignature(clone, maps)
        break
      case 'function':
        if (isRoot && copiedName != null) clone.id = copiedName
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
        if (isRoot && copiedName != null) clone.id = copiedName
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
  ) => copyNodes(sourceNodes, firstNodeId, null)

  const copyNodes = (
    sourceNodes: readonly TreeNode.Node[],
    firstNodeId: number,
    rename: { rootNode: TreeNode.Node; sourceNode: TreeNode.Node; name: string } | null,
  ) => {
    const maps = createMaps()
    sourceNodes.forEach((node) => collectIdentities(node, maps))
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
        element: cloneElement(sourceElement, rename?.name ?? null, maps, isRoot),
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
