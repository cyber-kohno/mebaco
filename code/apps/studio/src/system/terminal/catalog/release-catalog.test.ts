import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CommandContext } from '../command-types'

const mocks = vi.hoisted(() => ({
  appAreaStore: { value: 'develop' as unknown },
  developScreenStore: { value: 'workspace' as unknown },
  projectSessionStore: { value: { path: 'C:\\projects\\sample.mbc', isDirty: false } as unknown },
  save: vi.fn(),
}))

vi.mock('svelte/store', () => ({
  get: (store: { value: unknown }) => store.value,
}))
vi.mock('@system/workspace/screen', () => ({
  developScreenStore: mocks.developScreenStore,
}))
vi.mock('@system/application/navigation', () => ({
  appAreaStore: mocks.appAreaStore,
}))
vi.mock('../../project/project-session-store', () => ({
  default: { store: mocks.projectSessionStore },
}))
vi.mock('@system/project/release/package', () => ({
  ReleasePackage: { save: mocks.save },
}))

import createReleaseCatalog from './release-catalog'

const context = (): CommandContext => ({
  rootNode: {
    id: 1,
    element: { kind: 'project' },
    isOpen: true,
    children: [{
      id: 2,
      element: { kind: 'bundle', bundleId: 'bundle-uuid', id: 'desktop', launcherIds: ['a'] },
      isOpen: true,
      children: [],
    }],
  },
  selectedNodeId: 1,
  appendOutput: vi.fn(),
  clearOutputs: vi.fn(),
  close: vi.fn(),
  openPreview: vi.fn(),
  requestChoice: vi.fn(),
  requestInput: vi.fn(),
})

describe('release catalog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.appAreaStore.value = 'develop'
    mocks.developScreenStore.value = 'workspace'
    mocks.projectSessionStore.value = { path: 'C:\\projects\\sample.mbc', isDirty: false }
  })

  it('completes Bundle IDs and exports the selected Bundle', async () => {
    mocks.save.mockResolvedValue({ status: 'saved', fileName: 'desktop.mbcapp' })
    const command = createReleaseCatalog()
    const commandContext = context()

    expect(command.complete?.(commandContext, [])).toContainEqual({
      label: 'desktop', detail: '1 Launcher', insertText: 'release desktop',
    })
    await command.execute(commandContext, ['desktop'])

    expect(mocks.save).toHaveBeenCalledWith(
      commandContext.rootNode,
      expect.objectContaining({ bundleId: 'bundle-uuid' }),
    )
    expect(commandContext.appendOutput).toHaveBeenLastCalledWith(
      'success', 'Release package saved as desktop.mbcapp.',
    )
  })

  it('is available only in the develop workspace', () => {
    const command = createReleaseCatalog()
    expect(command.isAvailable?.(context())).toBe(true)
    mocks.appAreaStore.value = 'client'
    expect(command.isAvailable?.(context())).toBe(false)
  })

  it('completes and exports the Windows executable format', async () => {
    mocks.save.mockResolvedValue({ status: 'saved', fileName: 'desktop.exe' })
    const command = createReleaseCatalog()
    const commandContext = context()

    expect(command.complete?.(commandContext, ['desktop'])).toContainEqual({
      label: '--exe', detail: 'Windows x64 executable', insertText: 'release desktop --exe',
    })
    await command.execute(commandContext, ['desktop', '--exe'])

    expect(mocks.save).toHaveBeenCalledWith(
      commandContext.rootNode,
      expect.objectContaining({ id: 'desktop' }),
      'exe',
      { iconId: undefined, directLaunch: false },
    )
    expect(commandContext.appendOutput).toHaveBeenLastCalledWith(
      'success', 'Windows executable saved as desktop.exe.',
    )
  })

  it('offers --icon after --exe and completes file Asset IDs as its value', () => {
    const command = createReleaseCatalog()
    const commandContext = context()
    commandContext.rootNode.children.push({
      id: 3, isOpen: true, element: { kind: 'common' }, children: [{
        id: 4, isOpen: true, element: { kind: 'assets' }, children: [
          {
            id: 5, isOpen: true, children: [],
            element: {
              kind: 'asset', id: 'product', assetId: 'asset-uuid', type: 'file',
              content: { name: 'product.png', hash: 'hash', directories: [], files: [{ path: 'product.png', hash: 'hash', size: 20 }] },
            },
          },
          {
            id: 6, isOpen: true, children: [],
            element: { kind: 'asset', id: 'empty', assetId: 'empty-uuid', type: 'file', content: null },
          },
        ],
      }],
    })
    expect(command.complete?.(commandContext, ['desktop', '--'], '--')?.map(({ label }) => label)).toEqual(['--exe'])
    expect(command.complete?.(commandContext, ['desktop', '--exe', '--i'], '--i')).toContainEqual(
      { label: '--icon', detail: 'Executable icon Asset ID', insertText: 'release desktop --exe --icon ' },
    )
    expect(command.complete?.(commandContext, ['desktop', '--exe', '--icon', 'pro'], 'pro')).toEqual([
      { label: 'product', detail: 'product.png', insertText: 'release desktop --exe --icon product' },
    ])
    expect(command.complete?.(commandContext, ['desktop', '--exe', '--'], '--')?.map(({ label }) => label))
      .toEqual(['--icon', '--direct-launch'])
    expect(command.complete?.(commandContext, ['desktop', '--exe', '--icon', 'product', '--'], '--')?.map(({ label }) => label))
      .toEqual(['--direct-launch'])
    expect(command.complete?.(commandContext, ['desktop', '--exe', '--direct-launch', '--'], '--')?.map(({ label }) => label))
      .toEqual(['--icon'])
  })

  it.each([
    ['--exe', '--icon', 'product'],
    ['--icon', 'product', '--exe'],
  ])('exports with the icon when given %s %s %s', async (...flags) => {
    mocks.save.mockResolvedValue({ status: 'saved', fileName: 'desktop.exe' })
    const commandContext = context()
    await createReleaseCatalog().execute(commandContext, ['desktop', ...flags])
    expect(mocks.save).toHaveBeenCalledWith(
      commandContext.rootNode, expect.objectContaining({ id: 'desktop' }), 'exe', { iconId: 'product', directLaunch: false },
    )
  })

  it('rejects --icon without --exe before exporting', async () => {
    const commandContext = context()
    await createReleaseCatalog().execute(commandContext, ['desktop', '--icon', 'product'])
    expect(mocks.save).not.toHaveBeenCalled()
    expect(commandContext.appendOutput).toHaveBeenLastCalledWith('warning', '--icon requires --exe.')
  })

  it.each([
    [['--exe', '--direct-launch'], undefined],
    [['--direct-launch', '--icon', 'product', '--exe'], 'product'],
  ] as const)('exports a direct-launch executable with %j', async (flags, iconId) => {
    mocks.save.mockResolvedValue({ status: 'saved', fileName: 'desktop.exe' })
    const commandContext = context()
    await createReleaseCatalog().execute(commandContext, ['desktop', ...flags])
    expect(mocks.save).toHaveBeenCalledWith(
      commandContext.rootNode, expect.objectContaining({ id: 'desktop' }), 'exe', { iconId, directLaunch: true },
    )
  })

  it('rejects --direct-launch without --exe before exporting', async () => {
    const commandContext = context()
    await createReleaseCatalog().execute(commandContext, ['desktop', '--direct-launch'])
    expect(mocks.save).not.toHaveBeenCalled()
    expect(commandContext.appendOutput).toHaveBeenLastCalledWith('warning', '--direct-launch requires --exe.')
  })

  it('does not release a project that has never been saved', async () => {
    mocks.projectSessionStore.value = { path: null, isDirty: false }
    const commandContext = context()

    await createReleaseCatalog().execute(commandContext, ['desktop'])

    expect(mocks.save).not.toHaveBeenCalled()
    expect(commandContext.appendOutput).toHaveBeenLastCalledWith(
      'danger',
      'Project has not been saved. Save the project after building before releasing.',
    )
  })

  it('does not release a project with unsaved changes', async () => {
    mocks.projectSessionStore.value = { path: 'C:\\projects\\sample.mbc', isDirty: true }
    const commandContext = context()

    await createReleaseCatalog().execute(commandContext, ['desktop'])

    expect(mocks.save).not.toHaveBeenCalled()
    expect(commandContext.appendOutput).toHaveBeenLastCalledWith(
      'danger',
      'Project has unsaved changes. Save the project after building before releasing.',
    )
  })
})
