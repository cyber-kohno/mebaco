import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function capturePropertiesEditor() {
  const archive = await readFile(new URL('../../../../data/properties-editor.mbc', import.meta.url))
  const route = '/__docs-properties-editor'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/properties-editor.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1120, height: 620 },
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
    const openProject = page.getByRole('button', { name: 'プロジェクトを開く', exact: true })
    await openProject.waitFor({ timeout: 120000 })
    await page.evaluate((bytes) => window.setProjectBytes(bytes), [...archive])
    await openProject.click()
    const tree = page.getByRole('tree')
    await tree.getByRole('treeitem')
      .filter({ has: page.getByText('App', { exact: true }) })
      .getByText('properties-converter', { exact: true }).waitFor()
    const mainId = await page.evaluate(() => window.frameDevelopmentTree())
    const main = tree.locator(`[data-node-id="${mainId}"]`)
    await main.waitFor()
    await tree.getByText('japaneseText', { exact: true }).waitFor()
    await tree.getByText('unicodeText', { exact: true }).waitFor()
    await page.evaluate(() => {
      const labels = new Map([
        ['properties-converter', 'sample-app'],
        ['japaneseText', 'inputText'],
        ['unicodeText', 'resultText'],
      ])
      const textNodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      while (textNodes.nextNode()) {
        const text = textNodes.currentNode
        if (labels.has(text.nodeValue)) text.nodeValue = labels.get(text.nodeValue)
      }
      for (const value of document.querySelectorAll('.state-value .value-text')) {
        value.textContent = '…'
      }
    })
    await tree.getByText('inputText', { exact: true }).waitFor()
    const treeBounds = await tree.boundingBox()
    const rows = await tree.getByRole('treeitem').all()
    const lastRow = await rows.at(-1).boundingBox()
    assert.ok(treeBounds && lastRow && lastRow.y + lastRow.height <= treeBounds.y + treeBounds.height,
      'The framed development tree does not fit the screenshot.')
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(0, 0)
    const project = await page.screenshot({ animations: 'disabled' })

    await page.setViewportSize({ width: 1120, height: 690 })
    const preview = await openCommandPreview(page)
    await preview.getByRole('heading', { name: '.properties 変換エディタ', exact: true }).waitFor()
    await preview.getByRole('button', { name: '日本語 → Unicode エスケープ', exact: true }).click()
    const escaped = preview.getByRole('textbox').filter({ hasText: /app\.name=\\u[0-9a-f]{4}/i })
    await escaped.waitFor()
    await page.mouse.move(0, 0)
    const running = await preview.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error during capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, png] of [
      ['studio-development-tree.png', project],
      ['studio-app-preview.png', running],
    ]) {
      const path = new URL(name, output)
      await writeFile(path, png)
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
