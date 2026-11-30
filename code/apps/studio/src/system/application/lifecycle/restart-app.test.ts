import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ProjectGuard from '../../project/project-guard'
import TauriProcess from '../../infra/tauri/process'
import McpExitGuard from '../../mcp/mcp-exit-guard'
import { restartApp } from './restart-app'

vi.mock('../../project/project-guard', () => ({ default: { confirmDiscard: vi.fn() } }))
vi.mock('../../infra/tauri/process', () => ({ default: { relaunchApp: vi.fn() } }))
vi.mock('../../mcp/mcp-exit-guard', () => ({ default: { stopBeforeExit: vi.fn() } }))

describe('restartApp', () => {
  beforeEach(() => {
    vi.stubEnv('DEV', false)
    vi.mocked(ProjectGuard.confirmDiscard).mockResolvedValue(true)
    vi.mocked(McpExitGuard.stopBeforeExit).mockResolvedValue(true)
  })

  afterEach(() => vi.unstubAllEnvs())

  it('does not stop MCP or relaunch after canceling the unsaved changes confirmation', async () => {
    vi.mocked(ProjectGuard.confirmDiscard).mockResolvedValue(false)

    await restartApp()

    expect(McpExitGuard.stopBeforeExit).not.toHaveBeenCalled()
    expect(TauriProcess.relaunchApp).not.toHaveBeenCalled()
  })

  it('stops MCP and requests a process relaunch once when restart is requested twice', async () => {
    await Promise.all([restartApp(), restartApp()])

    expect(ProjectGuard.confirmDiscard).toHaveBeenCalledOnce()
    expect(McpExitGuard.stopBeforeExit).toHaveBeenCalledBefore(vi.mocked(TauriProcess.relaunchApp))
    expect(TauriProcess.relaunchApp).toHaveBeenCalledOnce()
  })
})
