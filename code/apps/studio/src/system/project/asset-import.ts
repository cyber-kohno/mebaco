import { lstat, readDir } from '@tauri-apps/plugin-fs'
import type Asset from '@system/model/asset/asset'
import NativeDialogController from '../ui/native-dialog-controller'
import TauriFileSystem from '../infra/tauri/filesystem'
import AssetContent from './asset-content'

export const importAsset = async (type: Asset.Type): Promise<Asset.Content | null> => {
  const store = AssetContent.project()
  const selected = await NativeDialogController.open({
    title: type === 'file' ? 'Select asset file' : 'Select asset folder',
    directory: type === 'directory',
    recursive: type === 'directory',
    multiple: false,
  })
  if (typeof selected !== 'string') return null
  const root = selected.replaceAll('\\', '/').replace(/\/+$/, '')
  const name = root.split('/').at(-1) || 'Folder'
  const entries = new Map<string, Uint8Array<ArrayBuffer>>()
  const directories: string[] = []
  const metadata = await lstat(selected)
  if (metadata.isSymlink || (type === 'file' ? !metadata.isFile : !metadata.isDirectory)) {
    throw new Error(`Select a regular ${type === 'file' ? 'file' : 'folder'}.`)
  }
  const visit = async (relative: string) => {
    for (const entry of await readDir(relative === '' ? selected : `${root}/${relative}`)) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`
      if (entry.isSymlink || (!entry.isFile && !entry.isDirectory)) {
        throw new Error(`The asset contains an unsupported entry '${path}'.`)
      }
      if (entry.isDirectory) {
        directories.push(path)
        await visit(path)
      } else {
        entries.set(path, Uint8Array.from(await TauriFileSystem.readBinaryFile(`${root}/${path}`)))
      }
    }
  }
  if (type === 'file') entries.set(name, Uint8Array.from(await TauriFileSystem.readBinaryFile(selected)))
  else await visit('')
  return AssetContent.create(type, name, entries, directories, store)
}
