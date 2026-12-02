<script lang="ts">
  import { untrack } from 'svelte'
  import type FormulaContext from '../formula/formula-context'
  import type TagElement from '@system/model/view/tag'
  import ActionEvaluator from '../action/action-evaluator'
  import FormulaContextValue from '../formula/formula-context'
  import FormulaEvaluator from '../formula/formula-evaluator'
  import ScriptError from '../script/script-error'
  import HtmlTag from '@system/model/element/html-tag'
  import TagAttributeCatalog from '@system/model/view/tag-attribute-catalog'
  import RenderContent from './RenderContent.svelte'
  import RetentionResolver from '../retention/retention-resolver'
  import RuntimeTree from '../runtime-tree'
  import RuntimeStateDependency from '../runtime-state-dependency'
  import type RuntimeState from '../runtime-state'
  import type ScriptErrorValue from '../script/script-error'
  import type TreeNode from '@system/model/tree/tree-node'
  import StyleDeclarationResolver from '../style/style-declaration-resolver'
  import RuntimeRefKey from '../ref/runtime-ref-key'
  import RuntimeRefRegistry from '../ref/runtime-ref-registry'
  import RuntimePartialKey from '../partial/runtime-partial-key'
  import RuntimePartialRegistry from '../partial/runtime-partial-registry'
  import { getRenderInstanceKey } from './render-instance-scope'
  import ExecutionPolicy from '../execution-policy'
  import RuntimeLog from '../log/runtime-log'
  import FunctionRunner from '../function/function-runner'
  import RuntimePreviewProbe from '../preview/runtime-preview-probe'

  type Props = {
    node: TreeNode.Node
    projectNode: TreeNode.Node
    styleCatalog: StyleDeclarationResolver.Catalog
    formulaContext: FormulaContext.Value
    renderRevision: number
    invalidateRuntime: () => void
    trackStateDependencies: RuntimeStateDependency.Tracker
    invalidateStateDependencies: RuntimeState.WriteHandler
    setActionError: (nodeId: number, error: ScriptErrorValue.Value | null) => void
    setStyleResult: (instanceKey: string, nodeId: number, result: StyleDeclarationResolver.Result | null) => void
    componentStack?: readonly number[]
  }

  let {
    node,
    projectNode,
    styleCatalog,
    formulaContext,
    renderRevision,
    invalidateRuntime,
    trackStateDependencies,
    invalidateStateDependencies,
    setActionError,
    setStyleResult,
    componentStack = [],
  }: Props = $props()

  const tag = $derived(RuntimeTree.isTagNode(node) ? node.element : null)
  let tagDomElement = $state<HTMLElement | null>(null)
  let refRegistrationError = $state<ScriptErrorValue.Value | null>(null)
  let partialRegistrationError = $state<ScriptErrorValue.Value | null>(null)
  let partialRevision = $state(0)
  const renderInstanceKey = getRenderInstanceKey(untrack(() => node.id))
  const inspection = RuntimePreviewProbe.current()
  $effect(() => {
    if (tagDomElement != null) {
      return inspection?.register(node.id, renderInstanceKey, tagDomElement, () => refKeyResult.key)
    }
  })
  const scopedRenderRevision = $derived(renderRevision + partialRevision)

  const retentionResult = $derived.by(() => {
    scopedRenderRevision
    return trackStateDependencies(() => RetentionResolver.resolve(node, formulaContext, projectNode))
  })

  const refKeyResult = $derived.by(() => {
    scopedRenderRevision
    return trackStateDependencies(() => RuntimeRefKey.resolve(tag?.refKey, retentionResult.context))
  })

  const partialKeyResult = $derived.by(() => {
    scopedRenderRevision
    return trackStateDependencies(() => RuntimePartialKey.resolve(
      tag?.partialKey,
      retentionResult.context,
    ))
  })

  const runtimeError = $derived(
    retentionResult.error
    ?? refKeyResult.error
    ?? partialKeyResult.error
    ?? refRegistrationError
    ?? partialRegistrationError,
  )

  $effect(() => {
    setActionError(retentionResult.errorNodeId ?? node.id, runtimeError)
    return () => setActionError(node.id, null)
  })

  $effect(() => {
    refRegistrationError = null
    if (tagDomElement == null || refKeyResult.key == null) return

    return RuntimeRefRegistry.register(
      retentionResult.context.$system,
      refKeyResult.key,
      tagDomElement,
      (message) => {
        refRegistrationError = message == null
          ? null
          : ScriptError.create('runtime', message)
      },
    )
  })

  $effect(() => {
    partialRegistrationError = null
    if (partialKeyResult.key == null) return

    return RuntimePartialRegistry.register(
      retentionResult.context.$invalidate,
      partialKeyResult.key,
      () => { partialRevision += 1 },
      (message) => {
        partialRegistrationError = message == null
          ? null
          : ScriptError.create('runtime', message)
      },
    )
  })

  const styleResult = $derived.by(() => {
    scopedRenderRevision
    return trackStateDependencies(() => tag == null
      ? { declarations: [], errors: [] }
      : styleCatalog.resolve(tag.styles, retentionResult.context))
  })

  $effect(() => {
    setStyleResult(renderInstanceKey, node.id, styleResult)
  })

  $effect(() => {
    return () => setStyleResult(renderInstanceKey, node.id, null)
  })

  const getAttributeValue = (
    value: TagElement.AttributeValue,
  ): unknown => {
    switch (value.type) {
      case 'literal':
        return value.value
      case 'formula': {
        const result = FormulaEvaluator.evaluateExpression(value.source, retentionResult.context)
        if (result.ok) return result.value

        inspection?.report(node.id, ScriptError.format(result.error))

        if (import.meta.env.DEV) {
          console.warn(
            '[Mebaco runtime] Failed to evaluate tag attribute.',
            ScriptError.format(result.error),
          )
        }
        return undefined
      }
    }
  }

  const runEventAction = async (
    attribute: TagElement.EventHandler,
    event: Event,
  ): Promise<void> => {
    if (attribute.preventDefault) event.preventDefault()
    if (attribute.stopPropagation) event.stopPropagation()

    const transaction = RuntimeRefRegistry.beginAction(retentionResult.context.$system, node.id)
    const mutableContext = FormulaContextValue.withExecutionPolicy(
      FormulaContextValue.create({
        ...retentionResult.context,
        $system: transaction.system,
        $event: event,
      }),
      ExecutionPolicy.create('mutable', 'event', node.id),
    )
    const eventContext = FormulaContextValue.forNode(mutableContext, node.id)
    eventContext.$fn = FunctionRunner.createNamespace(
      projectNode,
      node.id,
      eventContext,
    )
    const result = await ActionEvaluator.executeScriptAsync(
      attribute.action.source,
      eventContext,
    )
    transaction.complete(result.ok)

    if (!result.ok) {
      RuntimeLog.writeConsole('error', [
        '[Mebaco runtime] Tag event failed.',
        ScriptError.format(result.error),
      ])
      setActionError(node.id, result.error)
      return
    }

    setActionError(node.id, null)
    // Contenteditable input updates its live DOM before the state is committed
    // on blur. Forcing a full runtime render on every keystroke replaces its
    // text child and can reset the caret or discard the just-edited value.
    // Reactive state writes still invalidate their dependent expressions, and
    // afterRender callbacks request their own render through RuntimeRefRegistry.
    if (!(tagDomElement?.isContentEditable && attribute.name === 'input')) {
      eventContext.requestRender?.()
    }
  }

  const executeEventAction = async (attribute: TagElement.EventHandler, event: Event): Promise<void> => {
    const completeInspectionAction = inspection?.beginAction()
    try {
      await runEventAction(attribute, event)
    } finally {
      completeInspectionAction?.()
    }
  }

  const elementAttributes = $derived.by(() => {
    scopedRenderRevision
    return trackStateDependencies(() => {
    if (tag == null) return {}

    const attrs: Record<string, unknown> = {}
    tag.attributes.forEach((attribute) => {
      if (attribute.name.length === 0) return

      switch (attribute.type) {
        case 'attribute': {
          const policy = TagAttributeCatalog.resolvePolicy(tag.tagName, attribute.name)
          if (policy.status === 'reserved') break
          attrs[attribute.name] = getAttributeValue(attribute.value)
          break
        }
        case 'event':
          attrs[`on${attribute.name}`] = (event: Event) => {
            void executeEventAction(attribute, event)
          }
          break
      }
    })

    const internalClass = `mbc-runtime-instance-${renderInstanceKey}`
    attrs.class = typeof attrs.class === 'string' && attrs.class.length > 0
      ? `${attrs.class} ${internalClass}`
      : internalClass
    return attrs
    })
  })
</script>

{#if tag != null && retentionResult.error == null}
  {#if HtmlTag.canHaveChildren(tag.tagName)}
    <svelte:element this={tag.tagName} {...elementAttributes} bind:this={tagDomElement}>
      <RenderContent hostNode={node} {projectNode} {styleCatalog}
        formulaContext={retentionResult.context} evaluateRetention={false}
        renderRevision={scopedRenderRevision} {invalidateRuntime} {trackStateDependencies}
        {invalidateStateDependencies}
        {setActionError} {setStyleResult} {componentStack} />
    </svelte:element>
  {:else}
    <svelte:element this={tag.tagName} {...elementAttributes} bind:this={tagDomElement} />
  {/if}
{/if}
