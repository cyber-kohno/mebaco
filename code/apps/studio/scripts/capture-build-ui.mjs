import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function captureBuildUi() {
  const server = await createStudioBrowserServer('/__docs-build-ui', '/tests/docs-browser/build-ui.ts')
  let browser
  try {
    await server.listen()
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1300, height: 1160 }, locale: 'ja-JP', colorScheme: 'light', reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    const output = new URL('../../homepage/public/images/', import.meta.url)
    const save = (name, image) => writeFile(new URL(`ui-guide-${name}.png`, output), image)
    const area = async (locators) => {
      const boxes = await Promise.all(locators.map((locator) => locator.boundingBox()))
      assert.ok(boxes.every(Boolean))
      const viewport = page.viewportSize()
      const x = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.x))) - 12)
      const y = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.y))) - 6)
      const right = Math.min(viewport.width, Math.ceil(Math.max(...boxes.map((box) => box.x + box.width))) + 12)
      const bottom = Math.min(viewport.height, Math.ceil(Math.max(...boxes.map((box) => box.y + box.height))) + 6)
      return page.screenshot({ animations: 'disabled', clip: { x, y, width: right - x, height: bottom - y } })
    }
    await page.goto(new URL('/__docs-build-ui', server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    await page.getByRole('button', { name: '新規プロジェクト', exact: true }).click({ timeout: 120000 })
    const ids = await page.evaluate(() => window.populateUiExample())
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    for (const id of Object.values(ids)) await row(id).waitFor()
    await page.evaluate(() => document.fonts.ready)
    await save('tree', await area([
      row(ids.elements), row(ids.container), row(ids.heading), row(ids.group), row(ids.label), row(ids.input),
      row(ids.button), row(ids.buttonText),
    ]))
    const label = row(ids.label).locator('.tag-label')
    const rowBox = await row(ids.label).boundingBox()
    const labelBox = await label.boundingBox()
    await row(ids.label).click({
      button: 'right', position: { x: Math.ceil(labelBox.x + labelBox.width - rowBox.x) + 12, y: 16 },
    })
    await page.getByRole('menu').getByText('Add view', { exact: true }).hover()
    await page.getByRole('menu').getByText('Text content', { exact: true }).hover()
    const frames = page.getByRole('menu').locator('.frame')
    await save('add-text-menu', await area([label, frames.nth(0), frames.nth(1)]))
    await page.getByRole('button', { name: 'Close menu' }).click()
    await row(ids.input).click({ button: 'right', position: { x: 44, y: 16 } })
    await page.getByRole('menu').getByText('Modify', { exact: true }).click()
    const editor = page.locator('section.dialog[aria-label="Update Tag"]')
    await editor.getByRole('tab', { name: 'Attribute', exact: true }).click()
    await save('input-attributes', await editor.screenshot({ animations: 'disabled' }))
    await editor.getByRole('button', { name: 'キャンセル', exact: true }).click()
    await row(ids.app).click()
    await page.setViewportSize({ width: 1500, height: 1100 })
    const preview = await openCommandPreview(page)
    await preview.getByRole('heading', { name: '作業依頼' }).waitFor()
    assert.equal(await preview.getByPlaceholder('作業内容を入力').count(), 1)
    await preview.getByRole('button', { name: '登録', exact: true }).waitFor()
    await page.addStyleTag({ content: '.runtime-dialog:not(.maximized) { left: 56%; top: 72px; width: 42%; min-width: 0; height: 680px; }' })
    const bounds = await preview.boundingBox()
    assert.ok(bounds && bounds.x + bounds.width <= 1500)
    await page.mouse.move(0, 0)
    await save('preview', await page.screenshot({ animations: 'disabled' }))
    assert.deepEqual(errors, [])
    console.log('Captured UI tree, context menu, attributes and workspace Preview.')
  } finally {
    await browser?.close()
    await server.close()
  }
}
