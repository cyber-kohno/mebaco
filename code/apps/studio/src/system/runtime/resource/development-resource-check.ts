import { get } from 'svelte/store'
import type TreeNode from '@system/model/tree/tree-node'
import ResourceImportCatalog from '@system/model/app/import/resource-import-catalog'
import TransitionImportCatalog from '@system/model/app/import/transition-import-catalog'
import { translate } from '@system/application/localization'
import { ConfirmDialogController, confirmDialogStore } from '@system/ui/feedback/confirm'
import ResourceRuntime from './resource-runtime'
import ResourcePathValidator from './resource-path-validator'

namespace DevelopmentResourceCheck {
  const collectResources = (rootNode: TreeNode.Node, appNode: TransitionImportCatalog.AppNode) => {
    const appsById = new Map(TransitionImportCatalog.getAvailableApps(rootNode, appNode)
      .map((node) => [node.element.appId, node]))
    const visitedApps = new Set<string>()
    const resourceIds = new Set<string>()

    const visit = (node: TransitionImportCatalog.AppNode) => {
      if (visitedApps.has(node.element.appId)) return
      visitedApps.add(node.element.appId)
      ResourceImportCatalog.getResourceIds(node).forEach((id) => resourceIds.add(id))
      for (const id of TransitionImportCatalog.getTransitionIds(node)) {
        const target = appsById.get(id)
        if (target != null) visit(target)
      }
    }

    visit(appNode)
    if (resourceIds.size === 0) return []
    return ResourceImportCatalog.collectResources(rootNode)
      .filter(({ element }) => resourceIds.has(element.resourceId))
  }

  export const canLaunch = async (rootNode: TreeNode.Node, appNode: TransitionImportCatalog.AppNode): Promise<boolean> => {
    const bindings = ResourceRuntime.getDevelopmentBindings(rootNode)
    const resources = collectResources(rootNode, appNode)
    const issues = (await Promise.all(resources.map(async ({ element }) => {
      const status = await ResourcePathValidator.validate(element, bindings.get(element.resourceId) ?? '')
      if (ResourcePathValidator.isAccepted(status)) return []
      const name = element.name?.trim()
      const label = name && name !== element.id ? `${name} (${element.id})` : element.id
      return [`${label} — ${ResourcePathValidator.getMessage(status, element, translate)}`]
    }))).flat()

    if (issues.length === 0) return true
    if (get(confirmDialogStore) != null) return false
    return ConfirmDialogController.open({
      tone: 'warning',
      title: translate('debug.resources.title'),
      message: [translate('debug.resources.review'), ...issues],
      choices: [{ label: translate('debug.resources.launchAnyway'), role: 'proceed' }],
    })
  }
}

export default DevelopmentResourceCheck
