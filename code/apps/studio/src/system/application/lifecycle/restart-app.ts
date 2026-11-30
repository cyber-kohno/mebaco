import ProjectGuard from '../../project/project-guard'
import TauriProcess from '../../infra/tauri/process'
import McpExitGuard from '../../mcp/mcp-exit-guard'

let restartInProgress = false

export const restartApp = async () => {
  if (restartInProgress) return
  restartInProgress = true
  try {
    if (!await ProjectGuard.confirmDiscard()) return
    if (!await McpExitGuard.stopBeforeExit()) return

    if (import.meta.env.DEV) {
      const restartUrl = new URL(window.location.href)
      restartUrl.searchParams.set('restart', Date.now().toString())
      window.location.replace(restartUrl)
      return
    }

    await TauriProcess.relaunchApp()
  } finally {
    restartInProgress = false
  }
}
