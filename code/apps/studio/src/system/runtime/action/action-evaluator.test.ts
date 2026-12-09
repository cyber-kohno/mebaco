import { describe, expect, it, vi } from 'vitest'
import FormulaContext from '../formula/formula-context'
import FormulaEvaluator from '../formula/formula-evaluator'
import ActionEvaluator from './action-evaluator'
import RuntimeLog from '../log/runtime-log'

describe('ActionEvaluator transition scope', () => {
  it('exposes Partial invalidation to Actions but not expressions', () => {
    const invalidate = vi.fn()
    const context = FormulaContext.create({ $invalidate: invalidate })

    const actionResult = ActionEvaluator.executeScript(
      "$invalidate('task-3')",
      context,
    )
    const expressionResult = FormulaEvaluator.evaluateExpression(
      "$invalidate('task-3')",
      context,
    )

    expect(actionResult.ok).toBe(true)
    expect(invalidate).toHaveBeenCalledWith('task-3')
    expect(expressionResult.ok).toBe(false)
    if (!expressionResult.ok) {
      expect(expressionResult.message).toContain('$invalidate is not defined')
    }
  })

  it('exposes the transition namespace to Actions', () => {
    const transition = vi.fn()
    const context = FormulaContext.create({
      $transition: { userDetail: transition },
    })

    expect(ActionEvaluator.executeScript(
      '$transition.userDetail({ id: 1 })',
      context,
    ).ok).toBe(true)
    expect(transition).toHaveBeenCalledWith({ id: 1 })
  })

  it('does not expose the transition namespace to expressions', () => {
    const context = FormulaContext.create({
      $transition: { userDetail: vi.fn() },
    })

    const result = FormulaEvaluator.evaluateExpression(
      '$transition.userDetail({ id: 1 })',
      context,
    )

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toContain('$transition is not defined')
  })

  it('exposes Resource promises to synchronous Actions', async () => {
    const state: Record<string, unknown> = {}
    const read = vi.fn().mockResolvedValue('settings')
    const context = FormulaContext.create({
      $state: state,
      $resource: { settings: { read } },
    })

    const result = ActionEvaluator.executeScript(
      "$resource.settings.read().then((text) => { $state.value = text })",
      context,
    )

    expect(result.ok).toBe(true)
    expect(read).toHaveBeenCalledOnce()
    await Promise.resolve()
    expect(state.value).toBe('settings')
  })

  it('awaits promises in asynchronous Actions', async () => {
    const state: Record<string, unknown> = {}
    const context = FormulaContext.create({ $state: state })

    const result = await ActionEvaluator.executeScriptAsync(
      '$state.value = await Promise.resolve("loaded")',
      context,
    )

    expect(result.ok).toBe(true)
    expect(state.value).toBe('loaded')
  })

  it('allows a void early return in an asynchronous Action', async () => {
    const state: Record<string, unknown> = { after: false }
    const result = await ActionEvaluator.executeScriptAsync(
      'return; $state.after = true',
      FormulaContext.create({ $state: state }),
    )

    expect(result).toEqual({ ok: true, value: undefined })
    expect(state.after).toBe(false)
  })

  it('does not expose the Resource namespace to expressions', () => {
    const context = FormulaContext.create({
      $resource: { settings: { read: vi.fn() } },
    })

    const result = FormulaEvaluator.evaluateExpression(
      '$resource.settings',
      context,
    )

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toContain('$resource is not defined')
  })

  it('blocks a Common tag event from using App assets and HTTP static sources', async () => {
    const readText = vi.fn().mockResolvedValue('logo')
    const start = vi.fn().mockResolvedValue({ baseUrl: 'http://localhost:4310' })
    const app = FormulaContext.create({
      $asset: { logo: { url: 'blob:logo', readText } },
      $httpServer: { start, status: vi.fn(), stop: vi.fn(), issueToken: vi.fn(), tokenStatus: vi.fn(), revokeToken: vi.fn() },
    })
    const common = FormulaContext.withoutAppImports(app)
    const readLogo = 'await $asset.logo.readText()'
    const serveAssets = "await $httpServer.start(4310, { staticSource: { assetId: 'site', path: '.' } })"

    await expect(ActionEvaluator.executeScriptAsync(readLogo, common)).resolves.toMatchObject({ ok: false })
    await expect(ActionEvaluator.executeScriptAsync(serveAssets, common)).resolves.toMatchObject({
      ok: false, message: expect.stringContaining('require App Imports'),
    })
    expect(readText).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
    expect((await ActionEvaluator.executeScriptAsync(readLogo, app)).ok).toBe(true)
    expect((await ActionEvaluator.executeScriptAsync(serveAssets, app)).ok).toBe(true)

    const serveRoute = "await $httpServer.start(4310, { routes: [{ method: 'GET', path: '/', handler: () => ({ status: 200 }) }] })"
    expect((await ActionEvaluator.executeScriptAsync(serveRoute, common)).ok).toBe(true)
  })

  it('exposes a node-bound Log namespace to Actions but not expressions', () => {
    const info = vi.fn()
    const root = {
      id: 1,
      element: { kind: 'project' as const },
      isOpen: true,
      children: [],
    }
    const context = FormulaContext.create({
      logSession: RuntimeLog.create(root, {
        sink: { debug: vi.fn(), info, warn: vi.fn(), error: vi.fn() },
      }),
    })

    const actionResult = ActionEvaluator.executeScript(
      '$log.info("action")',
      FormulaContext.forNode(context, 27),
    )
    const expressionResult = FormulaEvaluator.evaluateExpression(
      '$log.info("expression")',
      FormulaContext.forNode(context, 28),
    )

    expect(actionResult.ok).toBe(true)
    expect(info).toHaveBeenCalledOnce()
    expect(String(info.mock.calls[0][0][0])).toContain('<node-27>')
    expect(expressionResult.ok).toBe(false)
    if (!expressionResult.ok) expect(expressionResult.message).toContain('$log is not defined')
  })
})
