import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function captureAppTransitionsGuide() {
  const route = '/__docs-app-transitions'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/app-transitions.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1120, height: 800 },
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
    const ids = await page.evaluate(() => window.populateTransitionExample())
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const openEditor = async (id, title) => {
      await row(id).click({ button: 'right', position: { x: 44, y: 16 } })
      await page.getByRole('menu').getByText('Modify', { exact: true }).click()
      return page.locator(`section.dialog[aria-label="${title}"]`)
    }
    const update = async (dialog) => {
      await dialog.getByRole('button', { name: '更新', exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    }
    await page.evaluate(() => document.fonts.ready)

    const transitions = await openEditor(ids.transitionsId, 'Update Transitions')
    const imports = transitions.getByRole('region', { name: 'Imported transition Apps' })
    await imports.getByRole('button', { name: 'Add', exact: true }).click()
    const target = imports.getByRole('combobox')
    await target.selectOption({ label: 'settings' })
    assert.equal(await target.locator('option:checked').textContent(), 'settings')
    const transitionsImage = await captureThrough(page, transitions, imports.locator('.row'))
    await update(transitions)

    const tag = await openEditor(ids.buttonId, 'Update Tag')
    await tag.getByRole('tab', { name: 'Attribute', exact: true }).click()
    await tag.getByRole('button', { name: 'Add Event', exact: true }).click()
    const event = tag.locator('.attribute-row')
    await event.locator('.suggest-input input').fill('click')
    await event.getByText('TypeScript Action', { exact: true }).click()
    const line = event.locator('.monaco-editor .view-line')
    await line.first().click()
    await page.keyboard.insertText('$transition.settings()')
    await line.filter({ hasText: '$transition.settings()' }).waitFor()
    const actionImage = await captureThrough(page, tag, event)
    await update(tag)

    await row(ids.homeId).getByText('home', { exact: true }).click()
    const preview = await openCommandPreview(page)
    const home = preview.getByRole('heading', { name: 'ホーム', exact: true })
    await home.waitFor()
    await preview.getByRole('button', { name: '設定を開く', exact: true }).click()
    await preview.getByRole('heading', { name: '設定', exact: true }).waitFor()
    await preview.getByText('ここはSettings Appの画面です。', { exact: true }).waitFor()
    await home.waitFor({ state: 'hidden' })
    await preview.getByRole('button', { name: 'Maximize preview' }).click()
    await page.setViewportSize({ width: 570, height: 230 })
    await page.mouse.move(0, 0)
    const previewImage = await preview.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error during the App transition capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['app-transition-imports.png', transitionsImage],
      ['app-transition-click-action.png', actionImage],
      ['app-transition-settings-preview.png', previewImage],
    ]) {
      const file = new URL(name, output)
      await writeFile(file, image)
      console.log(fileURLToPath(file))
    }
  } finally {
    try {
      await browser?.close()
    } finally {
      await server.close()
    }
  }
}

async function captureThrough(page, dialog, field) {
  await page.mouse.move(0, 0)
  const [bounds, last] = await Promise.all([dialog.boundingBox(), field.boundingBox()])
  assert.ok(bounds && last, 'The dialog and its settings must be visible.')
  const height = Math.min(bounds.height, last.y + last.height - bounds.y + 18)
  return page.screenshot({ animations: 'disabled', clip: { ...bounds, height } })
}
