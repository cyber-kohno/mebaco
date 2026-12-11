import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, runStudioCommand } from './studio-browser.mjs'

export async function captureMcpGuide() {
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
