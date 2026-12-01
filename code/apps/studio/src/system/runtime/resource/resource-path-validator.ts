import type ResourceImportCatalog from '@system/model/app/import/resource-import-catalog'
import TauriResourcePathValidation from '@system/infra/tauri/resource-path-validation'
import { translateFor, type Translator } from '@system/application/localization'

namespace ResourcePathValidator {
  export const DEBOUNCE_MS = 400

  export type Status =
    | 'not-specified'
    | 'checking'
    | TauriResourcePathValidation.Status

  export type State = {
    path: string
    status: Status
    detail?: string
  }

  export type Backend = (
    request: TauriResourcePathValidation.Request,
  ) => Promise<TauriResourcePathValidation.Result>

  export type Controller = {
    schedule: (resource: ResourceImportCatalog.ResourceElement, path: string) => void
    checkNow: (
      resource: ResourceImportCatalog.ResourceElement,
      path: string,
    ) => Promise<State | null>
    cancelAll: () => void
    dispose: () => void
  }

  export const createRequest = (
    resource: ResourceImportCatalog.ResourceElement,
    path: string,
  ): TauriResourcePathValidation.Request => ({
    path,
    expectedKind: resource.kind === 'directory-resource' ? 'directory' : 'file',
    allowMissingFile: resource.kind === 'sqlite-resource'
      && resource.access === 'read-write'
      && resource.create,
  })

  export const isAccepted = (state: State | undefined): boolean => (
    state?.status === 'valid' || state?.status === 'creatable'
  )

  export const validate = async (
    resource: ResourceImportCatalog.ResourceElement,
    path: string,
    backend: Backend = TauriResourcePathValidation.validate,
  ): Promise<State> => {
    if (path.trim().length === 0) return { path, status: 'not-specified' }
    try {
      return { path, ...await backend(createRequest(resource, path)) }
    } catch (error) {
      return { path, status: 'unavailable', detail: error instanceof Error ? error.message : String(error) }
    }
  }

  export const getMessage = (
    state: State,
    resource: ResourceImportCatalog.ResourceElement,
    translate: Translator = (key) => translateFor('en', key),
  ): string => {
    if (state.status === 'valid') return translate(resource.kind === 'directory-resource'
      ? 'resource.path.valid-directory'
      : 'resource.path.valid-file')
    return translate(`resource.path.${state.status}`)
  }

  export const create = (
    onUpdate: (resourceId: string, state: State) => void,
    backend: Backend = TauriResourcePathValidation.validate,
  ): Controller => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>()
    const generations = new Map<string, number>()
    let disposed = false

    const invalidate = (resourceId: string): number => {
      const timer = timers.get(resourceId)
      if (timer != null) clearTimeout(timer)
      timers.delete(resourceId)
      const generation = (generations.get(resourceId) ?? 0) + 1
      generations.set(resourceId, generation)
      return generation
    }

    const publish = (resourceId: string, state: State) => {
      if (!disposed) onUpdate(resourceId, state)
    }

    const run = async (
      resource: ResourceImportCatalog.ResourceElement,
      path: string,
      generation: number,
    ): Promise<State | null> => {
      const state = await validate(resource, path, backend)
      if (disposed || generations.get(resource.resourceId) !== generation) return null
      publish(resource.resourceId, state)
      return state
    }

    const prepare = (
      resource: ResourceImportCatalog.ResourceElement,
      path: string,
    ): { generation: number; immediate: State | null } => {
      const generation = invalidate(resource.resourceId)
      if (path.trim().length === 0) {
        const immediate: State = { path, status: 'not-specified' }
        publish(resource.resourceId, immediate)
        return { generation, immediate }
      }
      publish(resource.resourceId, { path, status: 'checking' })
      return { generation, immediate: null }
    }

    const checkNow = async (
      resource: ResourceImportCatalog.ResourceElement,
      path: string,
    ): Promise<State | null> => {
      const prepared = prepare(resource, path)
      if (prepared.immediate != null) return prepared.immediate
      return run(resource, path, prepared.generation)
    }

    const schedule = (
      resource: ResourceImportCatalog.ResourceElement,
      path: string,
    ) => {
      const prepared = prepare(resource, path)
      if (prepared.immediate != null) return
      const timer = setTimeout(() => {
        timers.delete(resource.resourceId)
        void run(resource, path, prepared.generation)
      }, DEBOUNCE_MS)
      timers.set(resource.resourceId, timer)
    }

    const cancelAll = () => {
      timers.forEach((timer) => clearTimeout(timer))
      timers.clear()
      generations.forEach((generation, resourceId) => {
        generations.set(resourceId, generation + 1)
      })
    }

    return {
      schedule,
      checkNow,
      cancelAll,
      dispose: () => {
        cancelAll()
        disposed = true
      },
    }
  }
}

export default ResourcePathValidator
