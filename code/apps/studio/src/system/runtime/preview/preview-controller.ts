import type App from '@system/model/app/app'
import type TreeNode from '@system/model/tree/tree-node'
import RuntimeSessionStore from '../runtime-session-store'
import RuntimeTree from '../runtime-tree'
import { ToastController } from '@system/ui/feedback/toast'
import ResourceRuntime from '../resource/resource-runtime'
import { get } from 'svelte/store'
import RuntimeLog from '../log/runtime-log'
import DevelopmentLog from '../log/development-log'
import StorageRuntime from '../storage/storage-runtime'
import type RuntimePreviewProbe from './runtime-preview-probe'
import TransitionImportCatalog from '@system/model/app/import/transition-import-catalog'
import DevelopmentResourceCheck from '../resource/development-resource-check'
import AssetContent from '@system/project/asset-content'
import AssetRuntime from '../asset/asset-runtime'

namespace PreviewController {
  export type OpenOptions = {
    projectNode: TreeNode.Node
    appDefinitionId: string
    launcherId?: string
    launchValues?: Readonly<Record<string, unknown>>
    resourcePaths?: Readonly<Record<string, string>>
    resourceSession?: ResourceRuntime.Session
    storageScope?: StorageRuntime.Scope
    storageSession?: StorageRuntime.Session
    assetContents?: AssetContent.Store
    logSession?: RuntimeLog.Session
    inspection?: RuntimePreviewProbe.Session
    presentation?: RuntimeSessionStore.Presentation
    // Internal multi-session entry point. Existing launch UIs retain replacement behavior.
    retainExisting?: boolean
  }

  type DevelopmentOptions = Pick<OpenOptions,
    'projectNode' | 'appDefinitionId' | 'launcherId' | 'launchValues' | 'presentation'>

  type DevelopmentResult = 'opened' | 'invalid' | 'cancelled'
  let openingDevelopment = false

  const findApp = (
    node: TreeNode.Node,
    appDefinitionId: string,
  ): TransitionImportCatalog.AppNode | null => {
    if (node.element.kind === 'app' && node.element.appId === appDefinitionId) {
      return node as TransitionImportCatalog.AppNode
    }
    for (const child of node.children) {
      const found = findApp(child, appDefinitionId)
      if (found != null) return found
    }
    return null
  }

  const openApp = (
    rootNode: TreeNode.Node,
    appNode: TreeNode.Node,
    launcherId?: string,
    launchValues?: Readonly<Record<string, unknown>>,
    resourceSession?: ResourceRuntime.Session,
    logSession?: RuntimeLog.Session,
    storageSession?: StorageRuntime.Session,
    inspection?: RuntimePreviewProbe.Session,
    presentation?: RuntimeSessionStore.Presentation,
    sessionId?: string,
    retainExisting = false,
    developmentLog?: DevelopmentLog,
    assetSession?: AssetRuntime.Session,
  ): boolean => {
    if (appNode.element.kind !== 'app') return false

    const runtime = RuntimeTree.createAppRuntime(appNode, rootNode)
    if (RuntimeTree.getEntryConfigurationError(runtime) != null) return false
    const effectiveResourceSession = resourceSession ?? ResourceRuntime.create(rootNode)
    const effectiveLogSession = logSession ?? RuntimeLog.create(rootNode)
    const effectiveStorageSession = storageSession ?? new StorageRuntime.Session(
      rootNode,
      StorageRuntime.developmentScope(rootNode),
    )

    const session: RuntimeSessionStore.Input = {
      app: appNode.element as App.Element,
      appNode,
      projectNode: rootNode,
      resourceSession: effectiveResourceSession,
      logSession: effectiveLogSession,
      developmentLog,
      storageSession: effectiveStorageSession,
      assetSession,
      launcherId,
      launchValues,
      inspection,
      presentation,
    }
    if (sessionId != null) return RuntimeSessionStore.replace(sessionId, session)
    if (retainExisting) RuntimeSessionStore.create(session)
    else RuntimeSessionStore.open(session)
    return true
  }

  const openSession = (
    options: OpenOptions,
    development = false,
  ): boolean => {
    const appNode = findApp(options.projectNode, options.appDefinitionId)
    if (appNode?.element.kind !== 'app') return false
    const logSession = options.logSession ?? RuntimeLog.create(options.projectNode)
    const resourceSession = options.resourceSession ?? (options.resourcePaths == null
      ? ResourceRuntime.create(options.projectNode)
      : ResourceRuntime.createWithPaths(options.projectNode, options.resourcePaths))
    const opened = openApp(
      options.projectNode,
      appNode,
      options.launcherId,
      options.launchValues,
      resourceSession,
      logSession,
      options.storageSession ?? new StorageRuntime.Session(
        options.projectNode,
        options.storageScope ?? StorageRuntime.developmentScope(options.projectNode),
      ),
      options.inspection,
      options.presentation,
      undefined,
      options.retainExisting,
      development ? new DevelopmentLog(logSession.history) : undefined,
      new AssetRuntime.Session(options.projectNode, options.assetContents ?? AssetContent.project()),
    )
    if (!opened) resourceSession.dispose()
    return opened
  }

  export const open = (options: OpenOptions): boolean => openSession(options)

  export const openDevelopment = async (options: DevelopmentOptions): Promise<DevelopmentResult> => {
    if (openingDevelopment) return 'cancelled'
    const appNode = findApp(options.projectNode, options.appDefinitionId)
    if (appNode == null || RuntimeTree.getEntryConfigurationError(
      RuntimeTree.createAppRuntime(appNode, options.projectNode),
    ) != null) return 'invalid'

    const previousSession = get(RuntimeSessionStore.store)
    openingDevelopment = true
    try {
      const canLaunch = await DevelopmentResourceCheck.canLaunch(options.projectNode, appNode)
      if (!canLaunch || get(RuntimeSessionStore.store) !== previousSession) return 'cancelled'
      return openSession(options, true) ? 'opened' : 'invalid'
    } finally {
      openingDevelopment = false
    }
  }

  export const openForSelectedNode = async (
    rootNode: TreeNode.Node,
    selectedNodeId: number,
    launcherId?: string,
    launchValues?: Readonly<Record<string, unknown>>,
  ): Promise<DevelopmentResult> => {
    const appNode = TransitionImportCatalog.findOwnerApp(rootNode, selectedNodeId)
    if (appNode == null) return 'invalid'
    return openDevelopment({ projectNode: rootNode, appDefinitionId: appNode.element.appId, launcherId, launchValues })
  }

  export const transition = (
    rootNode: TreeNode.Node,
    appDefinitionId: string,
    launchValues: Readonly<Record<string, unknown>>,
    sessionId?: string,
  ): boolean => {
    const currentSession = sessionId == null
      ? get(RuntimeSessionStore.store)
      : RuntimeSessionStore.find(sessionId)
    // Ignore delayed transitions from a runtime that has already been closed.
    if (currentSession == null || currentSession.projectNode !== rootNode) return false
    const appNode = findApp(rootNode, appDefinitionId)
    if (appNode == null) {
      ToastController.show('Transition target App was not found.', { tone: 'danger' })
      return false
    }
    return openApp(
      rootNode,
      appNode,
      undefined,
      launchValues,
      currentSession.resourceSession,
      currentSession.logSession,
      currentSession.storageSession,
      currentSession.inspection,
      currentSession.presentation,
      currentSession.id,
      false,
      currentSession.developmentLog,
      currentSession.assetSession,
    )
  }

  export const close = (sessionId?: string) => {
    RuntimeSessionStore.close(sessionId)
  }
}

export default PreviewController
