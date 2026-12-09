import type MebacoElement from '@system/model/element/element'
import type ElementEditSchema from './element-edit-schema'
import AssetContent from '@system/project/asset-content'
import { get } from 'svelte/store'
import type ElementDialogStore from './element-dialog-store'
import { elementDialogStore } from './element-dialog-store'

namespace ElementDialog {
  let pendingAssetFiles: AssetContent.Store | null = null

  const setSession = (session: ElementDialogStore.Session | null) => {
    pendingAssetFiles = null
    elementDialogStore.set(session)
  }

  export const isCurrent = (session: ElementDialogStore.Session): boolean => get(elementDialogStore) === session

  export const stageAssetFiles = (session: ElementDialogStore.Session, files: AssetContent.Store | null): boolean => {
    if (!isCurrent(session)) return false
    pendingAssetFiles = files
    return true
  }

  export const commitAssetFiles = (session: ElementDialogStore.Session, element: MebacoElement.Element) => {
    if (!isCurrent(session) || pendingAssetFiles == null || element.kind !== 'asset' || element.content == null) return
    const project = AssetContent.project()
    for (const { hash } of element.content.files) {
      const bytes = pendingAssetFiles.get(hash)
      if (bytes != null && !project.has(hash)) project.set(hash, bytes)
    }
    pendingAssetFiles = null
  }

  export const openCreate = (
    parentNodeId: number,
    schema: ElementEditSchema.Schema<MebacoElement.Element>,
    insertIndex?: number,
  ) => {
    setSession({
      mode: 'create',
      parentNodeId,
      insertIndex,
      schema,
    })
  }

  export const openUpdate = (
    nodeId: number,
    element: MebacoElement.Element,
    schema: ElementEditSchema.Schema<MebacoElement.Element>,
  ) => {
    setSession({
      mode: 'update',
      nodeId,
      element,
      schema,
    })
  }

  export const close = () => {
    setSession(null)
  }
}

export default ElementDialog
