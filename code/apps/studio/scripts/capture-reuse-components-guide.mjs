import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function captureReuseComponentsGuide() {
  const route = '/__docs-reuse-components'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/reuse-components.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1000, height: 520 },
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
    const ids = await page.evaluate(() => window.populatePanels())
    const tree = page.getByRole('tree')
    const bounds = await tree.boundingBox()
    for (const id of Object.values(ids)) {
      const row = tree.locator(`[data-node-id="${id}"]`)
      await row.waitFor()
      const rowBounds = await row.boundingBox()
      assert.ok(bounds && rowBounds && rowBounds.y + rowBounds.height <= bounds.y + bounds.height,
        `Panel definition row ${id} is outside the visible tree.`)
    }
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(0, 0)
    const treeImage = await page.screenshot({ animations: 'disabled' })

    await page.setViewportSize({ width: 850, height: 550 })
    const preview = await openCommandPreview(page)
    const pairs = [
      ['1つ目のパネル', 'こちらは最初のパネルの本文です。'],
      ['2つ目のパネル', 'こちらは別の本文です。'],
    ]
    for (const [title, body] of pairs) {
      const heading = preview.getByRole('heading', { name: title, exact: true })
      await heading.waitFor()
      const paragraph = await heading.evaluate((element) => element.nextElementSibling?.textContent)
      assert.equal(paragraph, body)
      await preview.getByText(body, { exact: true }).waitFor()
    }
    const previewImage = await preview.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error during Panel capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['reuse-panel-tree.png', treeImage],
      ['reuse-panel-preview.png', previewImage],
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
