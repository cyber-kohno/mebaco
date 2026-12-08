<script lang="ts">
  import { untrack } from 'svelte'
  import { SvelteMap } from 'svelte/reactivity'
  import RenderComponentContent from '../render/RenderComponentContent.svelte'
  import FormulaContext from '../formula/formula-context'
  import RuntimeState from '../runtime-state'
  import RuntimeStateDependency from '../runtime-state-dependency'
  import RuntimeConstant from '../runtime-constant'
  import RuntimeTree from '../runtime-tree'
  import ScriptError from '../script/script-error'
  import type TreeNode from '@system/model/tree/tree-node'
  import StyleElement from '@system/model/view/style/style'
  import StyleDeclarationResolver from '../style/style-declaration-resolver'
  import RuntimeProps from '../runtime-props'
  import RuntimeLaunch from '../runtime-launch'
  import type App from '@system/model/app/app'
  import RuntimeRefRegistry from '../ref/runtime-ref-registry'
  import RuntimePartialRegistry from '../partial/runtime-partial-registry'
  import PreviewController from '../preview/preview-controller'
  import RuntimeSessionStore from '../runtime-session-store'
  import FunctionRunner from '../function/function-runner'
  import RuntimeErrorScreen from './RuntimeErrorScreen.svelte'
  import RuntimeError from './runtime-error'
  import TransitionNamespace from '../transition/transition-namespace'
  import type ResourceRuntime from '../resource/resource-runtime'
  import HttpServerRuntime from '../http/http-server-runtime'
  import type RuntimeLog from '../log/runtime-log'
  import ResourceImportCatalog from '@system/model/app/import/resource-import-catalog'
  import type StorageRuntime from '../storage/storage-runtime'
  import type AssetRuntime from '../asset/asset-runtime'
  import RenderEffects from '../effect/RenderEffects.svelte'
  import ExecutionPolicy from '../execution-policy'
  import RuntimePreviewProbe from '../preview/runtime-preview-probe'
  import { provideRenderInstanceScope } from '../render/render-instance-scope'

  type Props = {
    sessionId: string
    appNode: TreeNode.Node
    projectNode: TreeNode.Node
    resourceSession: ResourceRuntime.Session
    logSession: RuntimeLog.Session
    storageSession: StorageRuntime.Session
    assetSession?: AssetRuntime.Session
    launcherId?: string
    launchValues?: Readonly<Record<string, unknown>>
    inspection?: RuntimePreviewProbe.Session
  }

  let { sessionId, appNode, projectNode, resourceSession, storageSession, assetSession, logSession, launcherId, launchValues, inspection }: Props = $props()
  RuntimePreviewProbe.provide(untrack(() => inspection))
  provideRenderInstanceScope(untrack(() => sessionId))
  let runtimeHost = $state<HTMLElement | null>(null)
  $effect(() => {
    if (runtimeHost != null && inspection != null) {
      return inspection.attach(runtimeHost, () => displayedRuntimeFailure)
    }
  })

  let renderRevision = $state(0)
  const stateRevisions = new SvelteMap<RuntimeStateDependency.Dependency, number>()
  let actionError = $state<{
    nodeId: number
    error: ScriptError.Value
  } | null>(null)
  // Once a runtime failure is observed, keep the failure latched. Rendering the
  // error screen unmounts renderers, whose cleanup effects report null; clearing
  // the failure here would remount them and create an update loop.
  let runtimeFailure = $state<RuntimeError.Failure | null>(null)
  let transitionRequested = $state(false)
  let styleResults = $state<Record<string, {
    nodeId: number
    result: StyleDeclarationResolver.Result
  }>>({})
  let dismissedStyleErrorNodeIds = $state<number[]>([])
  let runtimeStyleElement = $state<HTMLStyleElement | null>(null)
  const requestTransition: FormulaContext.TransitionRequest = (appDefinitionId, values) => {
    if (transitionRequested) return
    transitionRequested = true
    queueMicrotask(() => {
      if (!PreviewController.transition(projectNode, appDefinitionId, values, sessionId)) {
        transitionRequested = false
      }
    })
  }
  const runtimeSystem = RuntimeRefRegistry.createSystem({
    requestRender: () => invalidateRuntime(),
    reportError: (nodeId, error) => setActionError(nodeId, error),
  })
  const runtimeInvalidate = RuntimePartialRegistry.create()
  const runtimeTransition = $derived(TransitionNamespace.create(
    projectNode,
    appNode,
    requestTransition,
  ))
  const runtimeResources = $derived(resourceSession.getNamespace(
    ResourceImportCatalog.getResourceIds(appNode),
  ))
  const httpServer = $derived.by(() => {
    const assets = assetSession
    const app = appNode
    return HttpServerRuntime.create(resourceSession, ResourceImportCatalog.getResourceIds(app),
      assets == null ? undefined : (assetId, resourceSessionId) => assets.mountDirectory(app, assetId, resourceSessionId))
  })
  const runtimeStorage = $derived(storageSession.getNamespace(appNode))

  const runtime = $derived(RuntimeTree.createAppRuntime(appNode, projectNode))
  const runtimeConstants = $derived(RuntimeConstant.create(projectNode, appNode.id))
  const invalidateStateDependencies: RuntimeState.WriteHandler = (dependencies) => {
    if (dependencies.length === 0) return
    dependencies.forEach((dependency) => {
      const revision = untrack(() => stateRevisions.get(dependency)) ?? 0
      stateRevisions.set(dependency, revision + 1)
    })
  }
  const trackStateDependencies: RuntimeStateDependency.Tracker = (evaluate) => {
    const tracked = RuntimeStateDependency.track(evaluate)
    tracked.dependencies.forEach((dependency) => {
      stateRevisions.get(dependency)
    })
    return tracked.value
  }
  const runtimeState = $derived(RuntimeState.createState(
    runtime,
    launchValues == null ? {} : { ...launchValues },
    runtimeConstants.values,
    { onWrite: invalidateStateDependencies },
  ))
  const entryComponentNode = $derived(RuntimeTree.getEntryComponentNode(runtime))
  const baseFormulaContext = $derived(FormulaContext.create({
    $state: runtimeState,
    $const: runtimeConstants.values,
    $resource: runtimeResources,
    $asset: assetSession?.getNamespace(appNode),
    $httpServer: httpServer,
    $storage: runtimeStorage,
    logSession,
    $system: runtimeSystem,
    $invalidate: runtimeInvalidate,
    $transition: runtimeTransition,
    requestTransition,
    reportError: (nodeId, error) => setActionError(nodeId, error),
    requestRender: () => invalidateRuntime(),
    executionPolicy: ExecutionPolicy.create('mutable', 'launch', appNode.id),
  }))
  const launchResult = $derived(RuntimeLaunch.resolve({
    appNode: appNode as TreeNode.Node & { element: App.Element },
    projectNode,
    launcherId,
    launchValues,
    baseContext: baseFormulaContext,
  }))
  const effectiveRuntimeState = $derived(RuntimeState.createState(
    runtime,
    launchResult.values,
    runtimeConstants.values,
    { onWrite: invalidateStateDependencies },
  ))
  let entryStateFrame: {
    componentNode: TreeNode.Node
    parentState: Record<string, unknown>
    launchValues: Readonly<Record<string, unknown>>
    state: Record<string, unknown>
  } | null = null
  const entryComponentState = $derived.by(() => {
    if (entryComponentNode == null) return effectiveRuntimeState
    if (
      entryStateFrame?.componentNode === entryComponentNode
      && entryStateFrame.parentState === effectiveRuntimeState
      && entryStateFrame.launchValues === launchResult.values
    ) return entryStateFrame.state

    const state = RuntimeState.createComponentState(
      projectNode,
      effectiveRuntimeState,
      RuntimeTree.getComponentStateNodes(entryComponentNode),
      launchResult.values,
      runtimeConstants.values,
      { onWrite: invalidateStateDependencies },
    )
    entryStateFrame = {
      componentNode: entryComponentNode,
      parentState: effectiveRuntimeState,
      launchValues: launchResult.values,
      state,
    }
    return state
  })
  const appFormulaContext = $derived.by(() => {
    const context = FormulaContext.create({
      ...baseFormulaContext,
      $launch: launchResult.values,
      $state: effectiveRuntimeState,
      $system: runtimeSystem,
      executionPolicy: ExecutionPolicy.create('readonly', 'render', appNode.id),
    })
    context.$fn = FunctionRunner.createAppNamespace(
      projectNode,
      appNode.id,
      context,
    )
    return context
  })
  const entryProps = $derived(
    entryComponentNode == null
      ? RuntimeProps.empty()
      : trackStateDependencies(() => RuntimeProps.resolveEntry(
          runtime,
          entryComponentNode,
          appFormulaContext,
        )),
  )
  const formulaContext = $derived.by(() => {
    const context = FormulaContext.create({
      ...appFormulaContext,
      $props: entryProps.values,
      $state: entryComponentState,
    })
    context.$fn = FunctionRunner.createNamespace(
      projectNode,
      entryComponentNode?.id ?? appNode.id,
      context,
    )
    return context
  })

  $effect(() => {
    appNode.id
    transitionRequested = false
  })
  const styleCatalog = $derived(StyleDeclarationResolver.createCatalog(projectNode))
  const firstStyleError = $derived(Object.values(styleResults)
    .flatMap(({ nodeId, result }) => {
      if (dismissedStyleErrorNodeIds.includes(nodeId)) return []
      return result.errors.map((error) => ({ nodeId, error }))
    })[0] ?? null)
  const derivedRuntimeFailure = $derived.by(() => {
    if (runtimeConstants.errors.length > 0) {
      const failure = runtimeConstants.errors[0]
      return RuntimeError.fromScriptError(failure.error, {
        nodeId: failure.nodeId,
        elementKind: 'constant',
      })
    }
    if (launchResult.errors.length > 0) {
      return RuntimeError.unexpected(launchResult.errors[0], { nodeId: appNode.id })
    }
    if (actionError != null) {
      return RuntimeError.fromScriptError(actionError.error, { nodeId: actionError.nodeId })
    }
    if (firstStyleError != null) {
      const createFailure = firstStyleError.error.assertion === true
        ? RuntimeError.assertion
        : RuntimeError.unexpected
      return createFailure(StyleDeclarationResolver.formatError(firstStyleError.error), {
        nodeId: firstStyleError.nodeId,
      })
    }
    if (entryProps.errors.length > 0) {
      return RuntimeError.unexpected(entryProps.errors[0])
    }
    return null
  })
  const displayedRuntimeFailure = $derived(runtimeFailure ?? derivedRuntimeFailure)
  const runtimeErrorReport = $derived.by(() => {
    const failure = displayedRuntimeFailure
    return failure == null ? null : {
      failure,
      entries: logSession.history.snapshot(),
      occurredAt: new Date(),
    }
  })
  const runtimeStyleSheet = $derived.by(() => {
    const rules: string[] = []
    const emittedKeyframes = new Set<string>()
    Object.entries(styleResults).forEach(([instanceKey, entry]) => {
      const { result } = entry
      ;(result.keyframes ?? []).forEach((definition) => {
        if (emittedKeyframes.has(definition.name)) return
        emittedKeyframes.add(definition.name)
        const frames = definition.frames.map((frame) => {
          const style = document.createElement('div').style
          frame.declarations.forEach((declaration) => {
            style.setProperty(declaration.property, declaration.value)
          })
          const selectors = frame.selectors.map((selector) => `${selector}%`).join(', ')
          return `${selectors} { ${style.cssText} }`
        }).join(' ')
        rules.push(`@keyframes ${definition.name} { ${frames} }`)
      })
      const states = [null, ...StyleElement.states] as const
      states.forEach((state) => {
        const style = document.createElement('div').style
        result.declarations
          .filter((declaration) => declaration.state === state)
          .forEach((declaration) => {
            style.setProperty(declaration.property, declaration.value)
          })
        if (style.length === 0) return

        const suffix = state == null ? '' : `:${state}`
        rules.push(`.mbc-runtime-instance-${instanceKey}${suffix} { ${style.cssText} }`)
      })
    })
    return rules.join('\n')
  })
  $effect(() => {
    if (runtimeStyleElement == null) return
    runtimeStyleElement.textContent = runtimeStyleSheet
  })

  $effect(() => () => RuntimeRefRegistry.dispose(runtimeSystem))
  $effect(() => () => RuntimePartialRegistry.dispose(runtimeInvalidate))
  $effect(() => {
    return resourceSession.attachRequestRender(() => invalidateRuntime())
  })

  const invalidateRuntime = () => {
    renderRevision += 1
  }

  const scriptErrorsEqual = (
    left: ScriptError.Value | undefined,
    right: ScriptError.Value | undefined,
  ): boolean => (
    left?.stage === right?.stage
    && left?.message === right?.message
    && left?.line === right?.line
    && left?.column === right?.column
  )

  const arraysEqual = <T,>(
    left: readonly T[],
    right: readonly T[],
    isEqual: (leftItem: T, rightItem: T) => boolean,
  ): boolean => (
    left.length === right.length
    && left.every((leftItem, index) => isEqual(leftItem, right[index]))
  )

  const styleSourcesEqual = (
    left: StyleDeclarationResolver.DeclarationSource,
    right: StyleDeclarationResolver.DeclarationSource,
  ): boolean => (
    left.styleId === right.styleId
    && left.valueType === right.valueType
    && arraysEqual(left.path, right.path, (leftItem, rightItem) => leftItem === rightItem)
  )

  const styleDeclarationsEqual = (
    left: StyleDeclarationResolver.Declaration,
    right: StyleDeclarationResolver.Declaration,
  ): boolean => (
    left.property === right.property
    && left.value === right.value
    && left.state === right.state
    && styleSourcesEqual(left.source, right.source)
  )

  const styleErrorsEqual = (
    left: StyleDeclarationResolver.Error,
    right: StyleDeclarationResolver.Error,
  ): boolean => (
    left.type === right.type
    && left.message === right.message
    && left.styleId === right.styleId
    && left.referenceId === right.referenceId
    && left.parameterId === right.parameterId
    && left.property === right.property
    && left.assertion === right.assertion
    && scriptErrorsEqual(left.scriptError, right.scriptError)
    && arraysEqual(left.path, right.path, (leftItem, rightItem) => leftItem === rightItem)
  )

  const styleResultsEqual = (
    left: StyleDeclarationResolver.Result,
    right: StyleDeclarationResolver.Result,
  ): boolean => (
    arraysEqual(left.declarations, right.declarations, styleDeclarationsEqual)
    && arraysEqual(left.errors, right.errors, styleErrorsEqual)
  )

  const isEmptyStyleResult = (
    result: StyleDeclarationResolver.Result,
  ): boolean => result.declarations.length === 0 && result.errors.length === 0

  const setActionError = (
    nodeId: number,
    error: ScriptError.Value | null,
  ) => {
    const currentError = untrack(() => actionError)
    const nextError = error == null ? null : { nodeId, error }
    if (
      currentError?.nodeId === nextError?.nodeId
      && scriptErrorsEqual(currentError?.error, nextError?.error)
    ) return
    actionError = nextError
    if (error != null && runtimeFailure == null) {
      const session = RuntimeSessionStore.find(sessionId)
      if (session?.developmentLog != null) {
        logSession.recordDiagnostic('error', [ScriptError.format(error)], nodeId)
      }
      runtimeFailure = RuntimeError.fromScriptError(error, { nodeId })
    }
  }

  const setStyleResult = (
    instanceKey: string,
    nodeId: number,
    result: StyleDeclarationResolver.Result | null,
  ) => {
    const currentResults = untrack(() => styleResults)
    if (result == null || isEmptyStyleResult(result)) {
      if (currentResults[instanceKey] == null) return
      const nextResults = { ...currentResults }
      delete nextResults[instanceKey]
      styleResults = nextResults
      return
    }
    if (
      currentResults[instanceKey] != null
      && styleResultsEqual(currentResults[instanceKey].result, result)
    ) return
    styleResults = { ...currentResults, [instanceKey]: { nodeId, result } }
    if (result.errors.length > 0 && runtimeFailure == null) {
      const createFailure = result.errors[0].assertion === true
        ? RuntimeError.assertion
        : RuntimeError.unexpected
      runtimeFailure = createFailure(StyleDeclarationResolver.formatError(result.errors[0]), {
        nodeId,
      })
    }
  }
</script>

<div class="runtime-view" bind:this={runtimeHost}>
  <style bind:this={runtimeStyleElement}></style>
  {#if runtimeErrorReport != null}
    <RuntimeErrorScreen report={runtimeErrorReport} />
  {:else if entryComponentNode != null}
    <RenderComponentContent componentNode={entryComponentNode}
      {projectNode} {styleCatalog}
      {formulaContext} {renderRevision} {invalidateRuntime}
      {trackStateDependencies} {invalidateStateDependencies}
      {setActionError} {setStyleResult}
      componentStack={[entryComponentNode.id]} />
    {#key effectiveRuntimeState}
      <RenderEffects
        ownerNode={appNode}
        formulaContext={appFormulaContext}
        {renderRevision}
        {trackStateDependencies}
        {setActionError}
        {projectNode}
      />
    {/key}
  {/if}
</div>

<style>
  .runtime-view {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;
    padding: 0;
    box-sizing: border-box;
    background: #ffffff;
    color: #243f47;
    font-size: 0;
  }

  .runtime-view > :global(*) {
    vertical-align: top;
  }

</style>
