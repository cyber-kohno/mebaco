import { Channel, invoke } from '@tauri-apps/api/core'
import ResourceRuntime from '../resource/resource-runtime'

namespace HttpServerRuntime {
  type Route = { method: string; path: string; handler: string }
  type StaticFiles = { resourceId: string; path: string }
  export type Options = (
    | { routes: readonly [Route, ...Route[]]; static?: StaticFiles }
    | { static: StaticFiles; routes?: readonly Route[] }
  ) & {
    hostLabel?: string
    auth?: 'required' | 'none'
    devProxyOrigin?: string
    cors?: { allowedOrigins: readonly string[] }
  }

  export type Request = {
    method: string
    path: string
    params: Record<string, string>
    query: Record<string, string[]>
    headers: Record<string, string[]>
    body: unknown
  }

  type RequestMessage = { handler: string; requestId: string; request: Request }
  type ServerStatus = { state: 'listening' | 'stopping' | 'stopped'; baseUrl: string | null }
  type IssuedToken = { tokenId: string; token: string; expiresAt: string }
  type TokenStatus = { state: 'active' | 'expired' | 'revoked' | 'unknown'; remainingSeconds: number }
  type PendingApproval = { requestId: string; remainingSeconds: number }
  type ResolveFunctions = () => Record<string, (...args: unknown[]) => unknown>

  const validatePort = (port: number) => {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('A fixed port from 1 to 65535 is required.')
    }
  }

  export const create = (
    session: ResourceRuntime.Session,
    imports: readonly string[],
    resolveFunctions: ResolveFunctions,
  ) => {
    const target = (port: number) => {
      validatePort(port)
      return { port, sessionId: session.id }
    }

    return Object.freeze({
      start: async (port: number, options: Options): Promise<{ baseUrl: string }> => {
        const owner = target(port)
        const access = ResourceRuntime.getHttpAccess(session)
        const configuredStatic = options.static
        const nativeOptions = {
          ...options,
          ...(configuredStatic == null ? {} : {
            static: {
              ...configuredStatic,
              resourceId: access.directoryId(configuredStatic.resourceId, imports),
            },
          }),
        }
        const functions = resolveFunctions()
        for (const route of options.routes ?? []) {
          if (!Object.hasOwn(functions, route.handler) || typeof functions[route.handler] !== 'function') {
            throw new Error(`HTTP route handler '${route.handler}' is unavailable in the App.`)
          }
        }

        await access.ensureRegistered()
        const channel = new Channel<RequestMessage>(async ({ handler, requestId, request }) => {
          let response: unknown = null
          try {
            response = await functions[handler]?.(request) ?? null
            await invoke('http_server_respond', { target: owner, requestId, response })
          } catch {
            await invoke('http_server_respond', { target: owner, requestId, response: null }).catch(() => undefined)
          }
        })
        return invoke<{ baseUrl: string }>('http_server_start', { target: owner, options: nativeOptions, channel })
      },
      status: (port: number) => invoke<ServerStatus>('http_server_status', { target: target(port) }),
      stop: (port: number) => invoke<void>('http_server_stop', { target: target(port) }),
      issueToken: (port: number, options?: { expiresInSeconds?: number }) => invoke<IssuedToken>(
        'http_server_issue_token', { target: target(port), expiresInSeconds: options?.expiresInSeconds },
      ),
      tokenStatus: (port: number, tokenId: string) => invoke<TokenStatus>(
        'http_server_token_status', { target: target(port), tokenId },
      ),
      revokeToken: (port: number, tokenId: string) => invoke<void>(
        'http_server_revoke_token', { target: target(port), tokenId },
      ),
      listPendingApprovals: (port: number) => invoke<PendingApproval[]>(
        'http_server_pending_approvals', { target: target(port) },
      ),
      approve: (port: number, requestId: string) => invoke<void>(
        'http_server_approve', { target: target(port), requestId },
      ),
    })
  }

  export type Namespace = ReturnType<typeof create>
}

export default HttpServerRuntime
