import ClientPackage from './client-package'
import ResourcePathValidator from '@system/runtime/resource/resource-path-validator'
import PreviewController from '../runtime/preview/preview-controller'
import type ResourceImportCatalog from '@system/model/app/import/resource-import-catalog'
import { ReleaseBundle } from '@system/project/release/bundle'

namespace ClientLauncher {
  export type ResourceValidation = (
    resource: ResourceImportCatalog.ResourceElement,
    path: string,
  ) => Promise<boolean>

  export type Result =
    | { status: 'opened' }
    | { status: 'invalid'; message: string }

  const validateResource: ResourceValidation = async (resource, path) => (
    ResourcePathValidator.isAccepted(await ResourcePathValidator.validate(resource, path))
  )

  export const open = async (
    installedPackage: ClientPackage.Installed,
    launcherId: string,
    options: { validateResource?: ResourceValidation } = {},
  ): Promise<Result> => {
    const launcher = installedPackage.module.launchers.find((item) => (
      item.launcherId === launcherId
    ))
    if (launcher?.appId == null) {
      return { status: 'invalid', message: 'The selected Launcher is not available.' }
    }

    const analysis = ClientPackage.analyzeLauncher(installedPackage, launcherId)
    if (analysis.errors.length > 0) {
      return { status: 'invalid', message: analysis.errors[0] }
    }

    const check = options.validateResource ?? validateResource
    const resourcesReady = await Promise.all(analysis.resources.map((resource) => (
      check(resource.element, installedPackage.resourcePaths[resource.element.resourceId] ?? '')
    )))
    if (!resourcesReady.every(Boolean)) {
      return { status: 'invalid', message: 'The Launcher resource configuration is incomplete.' }
    }

    const opened = PreviewController.open({
      projectNode: ClientPackage.createRuntimeProject(installedPackage),
      appDefinitionId: launcher.appId,
      launcherId: launcher.launcherId,
      presentation: { type: 'application', title: launcher.name?.trim() || launcher.id },
      resourcePaths: installedPackage.resourcePaths,
      ...(installedPackage.assetContents == null ? {} : { assetContents: installedPackage.assetContents }),
      storageScope: {
        kind: 'package',
        id: installedPackage.manifest?.bundle.bundleId
          ?? installedPackage.module.bundle?.bundleId
          ?? installedPackage.installationId,
      },
    })
    return opened
      ? { status: 'opened' }
      : { status: 'invalid', message: 'The selected Launcher could not be opened.' }
  }

  export const openDirect = async (installedPackage: ClientPackage.Installed): Promise<Result> => {
    const { launchers, resources } = installedPackage.module
    const message = ReleaseBundle.getDirectLaunchError(launchers.length, resources.length)
    if (message != null) return { status: 'invalid', message }
    return open(installedPackage, launchers[0].launcherId)
  }
}

export default ClientLauncher
