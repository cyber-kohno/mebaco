import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

const declarations = [
  ['padding', '12px'],
  ['background-color', '#2563eb'],
  ['color', 'white'],
  ['font-size', '16px'],
  ['border', '0'],
  ['border-radius', '8px'],
]

export async function captureStyleGuide() {
  const route = '/__docs-style'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/style.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1080, height: 700 },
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
    const ids = await page.evaluate(() => window.populateStyleExample())
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    await row(ids.stylesId).click({ button: 'right' })
    await page.getByRole('button', { name: 'Add style', exact: true }).click()
    const editor = page.locator('section.dialog[aria-label="Create Style"]')
    await editor.locator('label').filter({ has: page.getByText('Id', { exact: true }) })
      .locator('input').fill('primary-button')
    await editor.getByRole('tab', { name: 'Properties', exact: true }).click()
    const properties = editor.getByRole('region', { name: 'Style properties' })
    const add = properties.getByRole('button', { name: 'Add', exact: true })
    const inputs = properties.locator('.prop-table .suggest-input input')
    for (const [index, [property, value]] of declarations.entries()) {
      await add.click()
      await inputs.nth(index * 2).fill(property)
      await inputs.nth(index * 2 + 1).fill(value)
    }
    await properties.getByRole('button', { name: 'Default', exact: true }).click()
    assert.deepEqual(await inputs.evaluateAll((fields) => fields.map((field) => field.value)), declarations.flat())
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(0, 0)
    const propertiesImage = await editor.screenshot({ animations: 'disabled' })
    await editor.getByRole('button', { name: '作成', exact: true }).click()
    await editor.waitFor({ state: 'hidden' })

    await row(ids.buttonId).click({ button: 'right', position: { x: 44, y: 18 } })
    await page.getByRole('button', { name: 'Modify', exact: true }).click()
    const tag = page.locator('section.dialog[aria-label="Update Tag"]')
    await tag.getByRole('tab', { name: 'Style', exact: true }).click()
    const applied = tag.getByRole('region', { name: 'Applied styles' })
    await applied.getByRole('button', { name: 'Add', exact: true }).click()
    await applied.getByText('Select style', { exact: true }).click()
    await page.getByRole('dialog', { name: 'Select style', exact: true })
      .getByRole('option', { name: /primary-button/ }).click()
    await tag.getByRole('button', { name: '更新', exact: true }).click()
    await tag.waitFor({ state: 'hidden' })

    await page.setViewportSize({ width: 850, height: 550 })
    const preview = await openCommandPreview(page)
    const button = preview.getByRole('button', { name: '保存する', exact: true })
    await button.waitFor()
    const appliedCss = await button.evaluate((element) => {
      const { padding, backgroundColor, color, fontSize, borderRadius } = getComputedStyle(element)
      return { padding, backgroundColor, color, fontSize, borderRadius }
    })
    assert.deepEqual(appliedCss, {
      padding: '12px', backgroundColor: 'rgb(37, 99, 235)', color: 'rgb(255, 255, 255)',
      fontSize: '16px', borderRadius: '8px',
    })
    const previewImage = await preview.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error during Style capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['style-properties.png', propertiesImage],
      ['style-tag-preview.png', previewImage],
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
