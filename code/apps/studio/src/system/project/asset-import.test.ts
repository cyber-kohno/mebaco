import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lstat, open, readDir, type FileInfo } from '@tauri-apps/plugin-fs'
import AppSettings from '@system/application/settings/app-settings-store'
import Asset from '@system/model/asset/asset'
import NativeDialogController from '../ui/native-dialog-controller'
import AssetContent from './asset-content'
import { importAsset } from './asset-import'

vi.mock('@tauri-apps/plugin-fs', () => ({ lstat: vi.fn(), open: vi.fn(), readDir: vi.fn() }))
vi.mock('../ui/native-dialog-controller', () => ({ default: { open: vi.fn() } }))

const root = 'C:/Assets'
const fileName = `${root}/image.png`
const fileInfo = (size: number): FileInfo => ({ size, isFile: true, isDirectory: false, isSymlink: false }) as FileInfo
const entry = (name: string, isDirectory = false) => ({ name, isFile: !isDirectory, isDirectory, isSymlink: false })
const select = (path: string) => vi.mocked(NativeDialogController.open).mockResolvedValueOnce(path)

const mockFile = (size: number) => {
  const file = {
    stat: vi.fn().mockResolvedValue(fileInfo(size)),
    read: vi.fn(async (buffer: Uint8Array) => buffer.length),
    close: vi.fn().mockResolvedValue(undefined),
  }
  vi.mocked(open).mockResolvedValueOnce(file as unknown as Awaited<ReturnType<typeof open>>)
  return file
}

describe('Asset upload limits', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    AppSettings.reset()
    AppSettings.applyLimits({ fileAssetUploadLimitMiB: 1, folderAssetUploadLimitMiB: 1 })
    AssetContent.replaceProject()
  })

  it('rejects an oversized file before opening it', async () => {
    AppSettings.applyLimits({ fileAssetUploadLimitMiB: 1, folderAssetUploadLimitMiB: 4 })
    select(fileName)
    vi.mocked(lstat).mockResolvedValueOnce(fileInfo(2 * Asset.bytesPerMiB))

    await expect(importAsset('file')).rejects.toThrow(/1 MiB.*2 MiB/)
    expect(open).not.toHaveBeenCalled()
  })

  it('checks the combined size of nested files before opening any file', async () => {
    AppSettings.applyLimits({ fileAssetUploadLimitMiB: 4, folderAssetUploadLimitMiB: 1 })
    select(root)
    vi.mocked(readDir)
      .mockResolvedValueOnce([entry('image.png'), entry('nested', true)])
      .mockResolvedValueOnce([entry('other.png')])
    vi.mocked(lstat)
      .mockResolvedValueOnce({ ...fileInfo(0), isFile: false, isDirectory: true })
      .mockResolvedValueOnce(fileInfo(Asset.bytesPerMiB))
      .mockResolvedValueOnce(fileInfo(Asset.bytesPerMiB / 2))

    await expect(importAsset('directory')).rejects.toThrow(/1 MiB.*1\.5 MiB/)
    expect(open).not.toHaveBeenCalled()
  })

  it('rejects a folder with too many entries even before checking file sizes', async () => {
    select(root)
    vi.mocked(lstat).mockResolvedValueOnce({ ...fileInfo(0), isFile: false, isDirectory: true })
    vi.mocked(readDir).mockResolvedValueOnce(Array.from({ length: 10_001 }, (_, index) => entry(`${index}.txt`)))

    await expect(importAsset('directory')).rejects.toThrow(/files and folders combined/)
    expect(lstat).toHaveBeenCalledOnce()
    expect(open).not.toHaveBeenCalled()
  })

  it('accepts a file exactly at the configured limit and reports its size', async () => {
    select(fileName)
    vi.mocked(lstat).mockResolvedValueOnce(fileInfo(Asset.bytesPerMiB))
    const file = mockFile(Asset.bytesPerMiB)

    const imported = await importAsset('file')

    expect(imported?.content.files[0]?.size).toBe(Asset.bytesPerMiB)
    expect(imported?.files.size).toBe(1)
    expect(AssetContent.project().size).toBe(0)
    expect(file.read.mock.calls.map(([buffer]) => buffer.length)).toEqual([Asset.bytesPerMiB])
    expect(file.close).toHaveBeenCalledOnce()
  })

  it('retains relative paths and totals the successfully imported folder contents', async () => {
    select(root)
    vi.mocked(readDir)
      .mockResolvedValueOnce([entry('image.png'), entry('nested', true)])
      .mockResolvedValueOnce([entry('other.png')])
    vi.mocked(lstat)
      .mockResolvedValueOnce({ ...fileInfo(0), isFile: false, isDirectory: true })
      .mockResolvedValueOnce(fileInfo(12))
      .mockResolvedValueOnce(fileInfo(20))
    mockFile(12)
    mockFile(20)

    const content = (await importAsset('directory'))?.content

    expect(content?.name).toBe('Assets')
    expect(content?.directories).toEqual(['nested'])
    expect(content?.files.map(({ path }) => path)).toEqual(['image.png', 'nested/other.png'])
    expect(Asset.formatSize(Asset.totalSize(content!))).toBe('32 B')
  })

  it('checks remaining capacity on the open handles if a file grew after the scan', async () => {
    select(root)
    vi.mocked(readDir).mockResolvedValueOnce([entry('image.png'), entry('other.png')])
    vi.mocked(lstat)
      .mockResolvedValueOnce({ ...fileInfo(0), isFile: false, isDirectory: true })
      .mockResolvedValue(fileInfo(Asset.bytesPerMiB / 2))
    const firstFile = mockFile(Asset.bytesPerMiB / 2)
    const grownFile = mockFile(Asset.bytesPerMiB)

    await expect(importAsset('directory')).rejects.toThrow(/1 MiB.*1\.5 MiB/)
    expect(firstFile.read).toHaveBeenCalledOnce()
    expect(grownFile.read).not.toHaveBeenCalled()
    expect(grownFile.close).toHaveBeenCalledOnce()
    expect(AssetContent.project().size).toBe(0)
  })

  it('reads only the checked size if a file grows during the read', async () => {
    select(fileName)
    vi.mocked(lstat).mockResolvedValueOnce(fileInfo(Asset.bytesPerMiB))
    const file = mockFile(Asset.bytesPerMiB)
    file.stat.mockResolvedValueOnce(fileInfo(Asset.bytesPerMiB)).mockResolvedValueOnce(fileInfo(2 * Asset.bytesPerMiB))

    await expect(importAsset('file')).rejects.toThrow(/1 MiB.*2 MiB/)
    expect(file.read.mock.calls.map(([buffer]) => buffer.length)).toEqual([Asset.bytesPerMiB])
    expect(file.close).toHaveBeenCalledOnce()
    expect(AssetContent.project().size).toBe(0)
  })

  it('stops reading and closes the file when a dialog cancels an in-flight upload', async () => {
    select(fileName)
    AppSettings.applyLimits({ fileAssetUploadLimitMiB: 2, folderAssetUploadLimitMiB: 1 })
    const size = 2 * Asset.bytesPerMiB
    vi.mocked(lstat).mockResolvedValueOnce(fileInfo(size))
    const file = mockFile(size)
    const uploads = new AbortController()
    file.read.mockImplementationOnce(async (buffer) => {
      uploads.abort()
      return buffer.length
    })

    await expect(importAsset('file', uploads.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(file.read).toHaveBeenCalledOnce()
    expect(file.close).toHaveBeenCalledOnce()
    expect(AssetContent.project().size).toBe(0)
  })
})
