import { lstat, open, readDir } from '@tauri-apps/plugin-fs'
import { translate } from '@system/application/localization'
import AppSettings from '@system/application/settings/app-settings-store'
import Asset from '@system/model/asset/asset'
import NativeDialogController from '../ui/native-dialog-controller'
import AssetContent from './asset-content'

const maxFolderEntries = 10_000

type ImportedAsset = { content: Asset.Content; files: AssetContent.Store }

export const importAsset = async (type: Asset.Type, signal?: AbortSignal): Promise<ImportedAsset | null> => {
  const selected = await NativeDialogController.open({
    title: type === 'file' ? 'Select asset file' : 'Select asset folder',
    directory: type === 'directory',
    recursive: type === 'directory',
    multiple: false,
  })
  signal?.throwIfAborted()
  if (typeof selected !== 'string') return null
  const root = selected.replaceAll('\\', '/').replace(/\/+$/, '')
  const name = root.split('/').at(-1) || 'Folder'
  const { fileAssetUploadLimitMiB, folderAssetUploadLimitMiB } = AppSettings.getLimits()
  const limitBytes = (type === 'file' ? fileAssetUploadLimitMiB : folderAssetUploadLimitMiB) * Asset.bytesPerMiB
  const files: { path: string; relative: string }[] = []
  const directories: string[] = []
  let scannedBytes = 0
  let scannedEntries = 0

  const checkSize = (bytes: number) => {
    if (bytes > limitBytes) {
      throw new Error(translate('workspace.asset.upload.limitExceeded', {
        size: Asset.formatSize(bytes), limit: Asset.formatSize(limitBytes),
      }))
    }
  }

  const addFile = (path: string, relative: string, size: number) => {
    scannedBytes += size
    checkSize(scannedBytes)
    files.push({ path, relative })
  }

  const metadata = await lstat(selected)
  signal?.throwIfAborted()
  if (metadata.isSymlink || (type === 'file' ? !metadata.isFile : !metadata.isDirectory)) {
    throw new Error(`Select a regular ${type === 'file' ? 'file' : 'folder'}.`)
  }
  const visit = async (relative: string) => {
    const children = await readDir(relative === '' ? selected : `${root}/${relative}`)
    signal?.throwIfAborted()
    scannedEntries += children.length
    if (scannedEntries > maxFolderEntries) {
      throw new Error(translate('workspace.asset.upload.entryLimitExceeded', { limit: maxFolderEntries.toLocaleString() }))
    }
    for (const entry of children) {
      const relativePath = relative === '' ? entry.name : `${relative}/${entry.name}`
      if (entry.isSymlink || (!entry.isFile && !entry.isDirectory)) {
        throw new Error(`The asset contains an unsupported entry '${relativePath}'.`)
      }
      if (entry.isDirectory) {
        directories.push(relativePath)
        await visit(relativePath)
      } else {
        const path = `${root}/${relativePath}`
        const info = await lstat(path)
        signal?.throwIfAborted()
        if (!info.isFile || info.isSymlink) throw new Error(`The asset contains an unsupported entry '${relativePath}'.`)
        addFile(path, relativePath, info.size)
      }
    }
  }
  if (type === 'file') addFile(selected, name, metadata.size)
  else await visit('')

  const entries = new Map<string, Uint8Array<ArrayBuffer>>()
  let readBytes = 0
  for (const { path, relative } of files) {
    signal?.throwIfAborted()
    const file = await open(path, { read: true })
    try {
      signal?.throwIfAborted()
      const info = await file.stat()
      signal?.throwIfAborted()
      checkSize(readBytes + info.size)
      if (!info.isFile) throw new Error(translate('workspace.asset.upload.fileChanged', { path: relative }))

      // Bound reads to the size of the open file, even if it grows during import.
      const bytes = new Uint8Array(info.size)
      let offset = 0
      while (offset < bytes.length) {
        const count = await file.read(bytes.subarray(offset, offset + Asset.bytesPerMiB))
        signal?.throwIfAborted()
        if (!count) throw new Error(translate('workspace.asset.upload.fileChanged', { path: relative }))
        offset += count
      }
      const finalInfo = await file.stat()
      checkSize(readBytes + finalInfo.size)
      if (finalInfo.size !== bytes.length) {
        throw new Error(translate('workspace.asset.upload.fileChanged', { path: relative }))
      }

      readBytes += bytes.length
      entries.set(relative, bytes)
    } finally {
      await file.close()
    }
  }

  const stagedFiles: AssetContent.Store = new Map()
  signal?.throwIfAborted()
  const content = await AssetContent.create(type, name, entries, directories, stagedFiles, signal)
  return { content, files: stagedFiles }
}
