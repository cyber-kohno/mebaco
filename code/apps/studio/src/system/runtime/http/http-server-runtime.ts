import { Channel, invoke } from '@tauri-apps/api/core'
import ResourceRuntime from '../resource/resource-runtime'

namespace HttpServerRuntime {
  type Response = { status: number; headers?: Record<string, string>; body?: unknown }
  type Handler = (request: Request) => Response | Promise<Response>
  type Route = { method: string; path: string; handler: Handler }
  type StaticSource = { resourceId: string; assetId?: never; path: string }
    | { assetId: string; resourceId?: never; path: string }
  export type Options = (
    | { routes: readonly [Route, ...Route[]]; staticSource?: StaticSource }
    | { staticSource: StaticSource; routes?: readonly Route[] }
  ) & {
    hostLabel?: string
    auth?: 'required' | 'none'
    cors?: { allowedOrigins: readonly string[] }
  }

  export type Request = {
    method: string
    path: string
    params: Partial<Record<string, string>>
    query: Partial<Record<string, string[]>>
    headers: Partial<Record<string, string[]>>
    body: unknown
  }

  type RequestMessage = { handler: string; requestId: string; request: Request }
  type ServerStatus = { state: 'listening' | 'stopping' | 'stopped'; baseUrl: string | null }
  type IssuedToken = { tokenId: string; token: string; expiresAt: string }
  type TokenStatus = { state: 'active' | 'expired' | 'revoked' | 'unknown'; remainingSeconds: number }

  const validatePort = (port: number) => {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('A fixed port from 1 to 65535 is required.')
    }
  }

  export const create = (
    session: ResourceRuntime.Session,
    imports: readonly string[],
    mountAsset?: (assetId: string, sessionId: string) => Promise<string>,
  ) => {
    const target = (port: number) => {
      validatePort(port)
      return { port, sessionId: session.id }
    }

    return Object.freeze({
      start: async (port: number, options: Options): Promise<{ baseUrl: string }> => {
        const owner = target(port)
        const access = ResourceRuntime.getHttpAccess(session)
        const configuredSource = options.staticSource
        if (configuredSource != null && (configuredSource.resourceId == null) === (configuredSource.assetId == null)) {
          throw new Error('Use one resourceId or assetId in staticSource.')
        }
        const directoryId = configuredSource?.resourceId == null ? undefined
          : access.directoryId(configuredSource.resourceId, imports)
        const handlers = new Map<string, Handler>()
        const routes = options.routes?.map(({ method, path, handler }, index) => {
          if (typeof handler !== 'function') {
            throw new Error(`HTTP route ${method} ${path} requires a handler function.`)
          }
          const handlerId = String(index)
          handlers.set(handlerId, handler)
          return { method, path, handler: handlerId }
        })
        await access.ensureRegistered()
        const resolveAsset = async (assetId: string) => {
          if (mountAsset == null) throw new Error('Folder assets are unavailable in this session.')
          return mountAsset(assetId, session.id)
        }
        const nativeOptions = {
          ...options,
          routes,
          ...(configuredSource == null ? {} : {
            staticSource: {
              path: configuredSource.path,
              ...(configuredSource.assetId == null
                ? { resourceId: directoryId }
                : { assetId: await resolveAsset(configuredSource.assetId) }),
            },
          }),
        }
        const channel = new Channel<RequestMessage>(async ({ handler, requestId, request }) => {
          let response: unknown = null
          try {
            response = await handlers.get(handler)?.(request) ?? null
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
    })
  }

  export type Namespace = ReturnType<typeof create>
}

export default HttpServerRuntime
