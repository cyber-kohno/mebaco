import JSZip from 'jszip'
import NativeDialogController from '../ui/native-dialog-controller'
import TauriFileSystem from '../infra/tauri/filesystem'
import { SCHEMA_GEN } from '../version'
import ProjectFile from './project-file'
import { getDialogDefaultPath, rememberDialogFolder } from './project-dialog-folders'

type ExportKind = 'app' | 'common-declare'
const format = 'mebaco-export'
const version = 1
export const exportExtension = '.mbcexp'
export const exportFilter = { name: 'Mebaco export', extensions: ['mbcexp'] }

export const createExportArchive = (kind: ExportKind, data: unknown): JSZip => {
  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify({ ...ProjectFile.createManifest(format), kind, version }))
  zip.file('data.json', JSON.stringify(data))
  return zip
}

export const readExportArchive = async (path: string, kind: ExportKind) => {
  if (!path.toLowerCase().endsWith(exportExtension)) throw new Error('Choose a .mbcexp file.')
  const zip = await ProjectFile.readArchive(path)
  const manifestEntry = zip.file('manifest.json')
  const dataEntry = zip.file('data.json')
  if (manifestEntry == null || dataEntry == null) throw new Error('Export archive is missing required entries.')
  const manifestText = await manifestEntry.async('string')
  const manifest = ProjectFile.parseManifest(manifestText, format)
  ProjectFile.assertCompatible(manifest)
  const header = JSON.parse(manifestText) as { kind?: unknown; version?: unknown }
  if (header.version !== version || manifest.schemaGen !== SCHEMA_GEN) {
    throw new Error('Unsupported Mebaco export version. Open the source .mbc and export it again.')
  }
  if (header.kind !== kind) throw new Error(`Expected export kind '${kind}'. Use a matching import command.`)
  const data: unknown = JSON.parse(await dataEntry.async('string'))
  return { zip, data }
}

export const saveExportArchive = async (zip: JSZip, title: string, name: string): Promise<boolean> => {
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
  const path = await NativeDialogController.save({
    title,
    defaultPath: getDialogDefaultPath('export', `${name}${exportExtension}`),
    filters: [exportFilter],
  })
  if (path == null) return false
  if (!path.toLowerCase().endsWith(exportExtension)) throw new Error('Choose a file name ending in .mbcexp.')
  await TauriFileSystem.writeBinaryFile(path, bytes)
  rememberDialogFolder('export', path)
  return true
}
