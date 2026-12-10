import { afterEach, describe, expect, it, vi } from 'vitest'
import { get } from 'svelte/store'
import { isTauri } from '@tauri-apps/api/core'
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import AppSettings, { appSettingsStore } from './app-settings-store'

vi.mock('@tauri-apps/api/core', async (importOriginal) => ({
  ...await importOriginal<typeof import('@tauri-apps/api/core')>(), isTauri: vi.fn(),
}))
vi.mock('@tauri-apps/plugin-fs', () => ({
  readTextFile: vi.fn(), writeTextFile: vi.fn(), mkdir: vi.fn(), rename: vi.fn(),
}))

afterEach(() => AppSettings.reset())

describe('AppSettings', () => {
  it('organizes settings by purpose instead of application area', () => {
    expect(get(appSettingsStore)).toEqual({
      general: {
        language: 'en',
        defaultArea: 'develop',
      },
      limits: {
        fileAssetUploadLimitMiB: 64,
        folderAssetUploadLimitMiB: 64,
      },
      codeEditor: {
        monacoTheme: 'mebaco-light',
        monacoFontSize: 13,
      },
      elementDefaults: {
        loopItemVariableName: 'item',
        loopIndexVariableName: 'index',
        functionSignatureMode: 'inline',
        functionImplementationMode: 'code',
      },
    })
  })

  it('updates the display language in memory', () => {
    AppSettings.setLanguage('ja')

    expect(AppSettings.getGeneral()).toMatchObject({ language: 'ja', defaultArea: 'develop' })
  })

  it('updates the default application area in memory', () => {
    AppSettings.setDefaultArea('client')

    expect(AppSettings.getGeneral().defaultArea).toBe('client')
  })

  it('migrates the shared upload limit and persists separate file and folder limits', async () => {
    vi.mocked(isTauri).mockReturnValue(true)
    const { elementDefaults, codeEditor } = AppSettings.getInitialState()
    const oldSettings = {
      general: { language: 'ja', defaultArea: 'client', assetUploadLimitMiB: 48 },
      elementDefaults,
      codeEditor,
    }
    vi.mocked(readTextFile).mockResolvedValueOnce(JSON.stringify(oldSettings))

    await AppSettings.initialize()
    expect(AppSettings.getGeneral()).toEqual({ language: 'ja', defaultArea: 'client' })
    expect(AppSettings.getLimits()).toEqual({ fileAssetUploadLimitMiB: 48, folderAssetUploadLimitMiB: 48 })
    expect(writeTextFile).toHaveBeenCalledOnce()

    AppSettings.applyLimits({ fileAssetUploadLimitMiB: 96, folderAssetUploadLimitMiB: 128 })
    AppSettings.applyLimits({ fileAssetUploadLimitMiB: 0, folderAssetUploadLimitMiB: 128 })
    AppSettings.applyLimits({ fileAssetUploadLimitMiB: 96, folderAssetUploadLimitMiB: 1.5 })
    await AppSettings.save()
    const saved = vi.mocked(writeTextFile).mock.lastCall?.[1]
    expect(saved).toBeDefined()

    AppSettings.reset()
    vi.mocked(readTextFile).mockResolvedValueOnce(saved!)
    await AppSettings.initialize()
    expect(AppSettings.getGeneral()).toEqual({ language: 'ja', defaultArea: 'client' })
    expect(AppSettings.getLimits()).toEqual({ fileAssetUploadLimitMiB: 96, folderAssetUploadLimitMiB: 128 })
    expect(writeTextFile).toHaveBeenCalledTimes(2)
  })

  it('starts with the existing element creation defaults', () => {
    expect(AppSettings.getElementDefaults()).toEqual({
      loopItemVariableName: 'item',
      loopIndexVariableName: 'index',
      functionSignatureMode: 'inline',
      functionImplementationMode: 'code',
    })
    expect(AppSettings.getCodeEditor()).toEqual({
      monacoTheme: 'mebaco-light',
      monacoFontSize: 13,
    })
  })

  it('updates the Monaco theme in memory', () => {
    AppSettings.setMonacoTheme('visual-studio-dark')

    expect(AppSettings.getCodeEditor()).toEqual({
      monacoTheme: 'visual-studio-dark',
      monacoFontSize: 13,
    })
  })

  it('updates a valid Monaco font size in memory', () => {
    expect(AppSettings.setMonacoFontSize(18)).toBe(true)

    expect(AppSettings.getCodeEditor()).toEqual({
      monacoTheme: 'mebaco-light',
      monacoFontSize: 18,
    })
  })

  it('rejects invalid Monaco font sizes', () => {
    expect(AppSettings.setMonacoFontSize(9)).toBe(false)
    expect(AppSettings.setMonacoFontSize(33)).toBe(false)
    expect(AppSettings.setMonacoFontSize(13.5)).toBe(false)
    expect(AppSettings.getCodeEditor().monacoFontSize).toBe(13)
  })

  it('updates valid element defaults in memory', () => {
    expect(AppSettings.setLoopItemVariableName('entry')).toBe(true)
    expect(AppSettings.setLoopIndexVariableName('i')).toBe(true)
    AppSettings.setFunctionSignatureMode('refer')
    AppSettings.setFunctionImplementationMode('procedure')

    expect(AppSettings.getElementDefaults()).toEqual({
      loopItemVariableName: 'entry',
      loopIndexVariableName: 'i',
      functionSignatureMode: 'refer',
      functionImplementationMode: 'procedure',
    })
  })

  it('rejects invalid Loop index variable names', () => {
    expect(AppSettings.setLoopIndexVariableName('0index')).toBe(false)
    expect(AppSettings.setLoopIndexVariableName('while')).toBe(false)
    expect(AppSettings.getElementDefaults().loopIndexVariableName).toBe('index')
  })

  it('rejects invalid Loop item variable names', () => {
    expect(AppSettings.setLoopItemVariableName('0item')).toBe(false)
    expect(AppSettings.setLoopItemVariableName('while')).toBe(false)
    expect(AppSettings.getElementDefaults().loopItemVariableName).toBe('item')
  })
})
