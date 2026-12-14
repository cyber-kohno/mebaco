import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, runStudioCommand } from './studio-browser.mjs'

export async function captureMcpGuide({ editExample = false } = {}) {
  const route = '/__docs-mcp'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/mcp.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1080, height: 660 },
      deviceScaleFactor: 1,
      locale: 'ja-JP',
      colorScheme: 'light',
      reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (error) => {
      errors.push(error.message)
      console.error(error.message)
    })
    await page.goto(new URL(route, server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    await page.getByRole('button', { name: '新規プロジェクト', exact: true }).click({ timeout: 120000 })
    await page.getByRole('tree').waitFor()
    const example = editExample ? await page.evaluate(() => window.mcpGuide.prepareHomepageProject()) : null
    const terminal = await runStudioCommand(page, 'mcp start')
    await terminal.getByText('MCP development session is available.', { exact: false }).waitFor()
    await page.keyboard.press('Escape')
    await terminal.waitFor({ state: 'hidden' })
    const published = page.getByRole('status', { name: /^MCP 公開中/ })
    await published.waitFor()
    const diagnosticsButton = page.getByRole('button', { name: 'MCP 接続診断を開く' })
    await diagnosticsButton.waitFor()
    await page.getByRole('button', { name: 'Close Reference Graph', exact: true }).click()
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(0, 0)
    if (example != null) {
      const image = await captureHomepageEdit(page, example)
      assert.deepEqual(errors, [], 'Studio raised an error during MCP edit capture.')
      const output = new URL('../../homepage/public/images/', import.meta.url)
      await mkdir(output, { recursive: true })
      const path = new URL('home-mcp-result-tree.png', output)
      await writeFile(path, image)
      console.log(fileURLToPath(path))
      return
    }
    const publicationImage = await page.screenshot({
      animations: 'disabled',
      clip: { x: 0, y: 0, width: 1080, height: 296 },
    })

    await page.evaluate(() => window.mcpGuide.requestOverview())
    const response = await page.waitForFunction(() => window.mcpGuide.getOverview())
    const overview = await response.jsonValue()
    assert.equal(overview.error, undefined)
    assert.ok(overview.result, 'The Studio handler did not return a project overview.')
    await diagnosticsButton.click()
    const dialog = page.getByRole('dialog', { name: 'MCP 接続診断', exact: true })
    const counter = (label) => dialog.locator('dl > div')
      .filter({ has: page.getByText(label, { exact: true }) }).locator('dd')
    await counter('互換な外部要求の受付数').filter({ hasText: /^1$/ }).waitFor()
    await counter('互換性による拒否数').filter({ hasText: /^0$/ }).waitFor()
    await dialog.getByText(/^Mebaco .*MCP通信世代/).waitFor()
    await dialog.getByText('Studioで観測した拒否はありません。', { exact: true }).waitFor()
    await page.mouse.move(0, 0)
    const diagnosticsImage = await dialog.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error during MCP guide capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['mcp-session-published.png', publicationImage],
      ['mcp-connection-diagnostics.png', diagnosticsImage],
    ]) {
      const path = new URL(name, output)
      await writeFile(path, image)
      console.log(fileURLToPath(path))
    }
  } finally {
    try {
      await browser?.close()
    } finally {
      await server.close()
    }
  }
}

async function captureHomepageEdit(page, { elementsId, buttonId }) {
  const request = async (method, params) => {
    const response = await page.evaluate(({ method, params }) => window.mcpGuide.request(method, params), { method, params })
    assert.equal(response.error, undefined, JSON.stringify(response))
    return response.result
  }
  const overview = await request('getProjectOverview')
  assert.equal(overview.apps.length, 1)
  const edit = await request('checkoutEditSession', { expectedRevision: overview.revision })
  const result = await request('insertNode', {
    checkoutId: edit.checkoutId, expectedRevision: edit.revision, parentNodeId: elementsId, kind: 'tag', tagName: 'p',
  })
  assert.equal(result.changed, true)
  const text = await request('insertNode', {
    checkoutId: edit.checkoutId, expectedRevision: result.revision, parentNodeId: result.nodeId, kind: 'text', value: '変換結果',
  })
  assert.equal(text.changed, true)
  await request('checkinEditSession', { checkoutId: edit.checkoutId, expectedRevision: text.revision })
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await page.evaluate(({ elementsId, buttonId, resultId }) => {
    window.mcpGuide.frameHomepageTree(elementsId, buttonId, resultId)
  }, { elementsId, buttonId, resultId: result.nodeId })
  const tree = page.getByRole('tree')
  await tree.getByText('変換結果').waitFor()
  await tree.locator(`[data-node-id="${result.nodeId}"][aria-selected="true"]`).waitFor()
  await page.mouse.move(0, 0)
  return page.screenshot({ animations: 'disabled', clip: { x: 0, y: 0, width: 1080, height: 314 } })
}
