import { emit } from '@tauri-apps/api/event'
import { mockIPC } from '@tauri-apps/api/mocks'
import { mount } from 'svelte'
import '../../src/app.css'
import AppRoot from '@system/AppRoot.svelte'
import { setLanguagePreview } from '@system/application/localization'
import type TauriMcp from '@system/infra/tauri/mcp'
import { PRODUCT_INFO } from '@system/version'

const session = {
  sessionId: '11111111-1111-4111-8111-111111111111',
  endpoint: 'http://127.0.0.1:4310',
  pid: 1,
}
const overviewRequest = { id: 'guide-overview', method: 'getProjectOverview', params: {} }
let published = false
let overview: TauriMcp.BridgeResponse | undefined

mockIPC((command, args) => {
  switch (command) {
    case 'client_get_startup_launch_request':
      return null
    case 'edit_history_clear':
    case 'mcp_update_session_dirty':
      return
    case 'mcp_start_session':
      published = true
      return session
    case 'mcp_probe_session':
      return { application: 'Mebaco Studio', status: 'ready' }
    case 'mcp_respond': {
      const { response } = args as { response: TauriMcp.BridgeResponse }
      if (response.id !== overviewRequest.id) throw new Error('Unexpected bridge response.')
      overview = response
      return
    }
    case 'mcp_diagnostics':
      return {
        sessionId: published ? session.sessionId : null,
        identity: PRODUCT_INFO,
        accepted: overview?.result != null ? 1 : 0,
        rejected: 0,
        history: [],
      } satisfies TauriMcp.Diagnostics
    default:
      throw new Error(`Unexpected Tauri command in the MCP guide fixture: ${command}`)
  }
}, { shouldMockEvents: true })

document.documentElement.lang = 'ja'
setLanguagePreview('ja')
mount(AppRoot, { target: document.getElementById('app')! })
Object.assign(window, {
  mcpGuide: {
    requestOverview: () => emit('mebaco://mcp/request', overviewRequest),
    getOverview: () => overview,
  },
})
