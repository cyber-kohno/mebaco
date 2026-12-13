import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, runStudioCommand } from './studio-browser.mjs'

export async function captureLaunchArgumentsGuide() {
  const route = '/__docs-launch-arguments'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/launch-arguments.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1050, height: 800 },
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
    const ids = await page.evaluate(() => window.populateInventoryApp())
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const menuItem = (name) => page.getByRole('menu').getByText(name, { exact: true })
    const openMenu = (id) => row(id).click({ button: 'right', position: { x: 44, y: 16 } })
    const editor = (title) => page.locator(`section.dialog[aria-label="${title}"]`)
    const idField = (dialog) => dialog.locator('label')
      .filter({ has: page.getByText('Id', { exact: true }) }).locator('input')
    const confirm = async (dialog, name) => {
      await dialog.getByRole('button', { name, exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    }
    await page.evaluate(() => document.fonts.ready)

    for (const { id, type } of [
      { id: 'dbTarget', type: 'string' },
      { id: 'adminMode', type: 'boolean' },
    ]) {
      await openMenu(ids.argumentsId)
      await menuItem('Add argument').click()
      const argument = editor('Create Launch Argument')
      await idField(argument).fill(id)
      await argument.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption(type)
      assert.equal(await argument.getByRole('checkbox', { name: 'Use Default Value' }).isChecked(), false)
      await confirm(argument, '作成')
    }

    await openMenu(ids.paragraphId)
    await menuItem('Add view').hover()
    await menuItem('Text content').click()
    const text = editor('Create Text')
    await text.getByRole('button', { name: 'Use formula', exact: true }).click()
    const field = text.getByRole('button', { name: 'Text formula', exact: true })
    await field.click()
    const formula = page.getByRole('dialog', { name: 'Text formula editor', exact: true })
    await formula.locator('.monaco-editor .view-line').first().click()
    await page.keyboard.insertText("'DB 接続先: ' + $launch.dbTarget + ' / 管理操作: ' + ($launch.adminMode ? '表示' : '非表示')")
    await field.and(page.locator('[data-formula-status="verified"]')).waitFor()
    await formula.getByRole('button', { name: 'Close Text formula editor', exact: true }).click()
    await formula.waitFor({ state: 'hidden' })
    await confirm(text, '作成')

    await openMenu(ids.entryId)
    await menuItem('Modify').click()
    const entry = editor('Update Entry')
    assert.equal(await entry.getByRole('combobox', { name: 'Component', exact: true })
      .locator('option:checked').textContent(), 'Main')
    await entry.getByText('This Component has no Value Props.', { exact: true }).waitFor()
    await confirm(entry, 'キャンセル')

    const captures = []
    for (const { environment, adminMode, launcherFile, previewFile } of [
      { environment: 'test', adminMode: true, launcherFile: 'launch-arguments-launcher.png', previewFile: 'launch-arguments-preview.png' },
      { environment: 'production', adminMode: false, launcherFile: 'launch-arguments-production-launcher.png', previewFile: 'launch-arguments-production-preview.png' },
    ]) {
      await openMenu(ids.launchersId)
      await menuItem('Add launcher').click()
      const launcher = editor('Create Launcher')
      await idField(launcher).fill(environment)
      await launcher.locator('label').filter({ has: page.getByText('App', { exact: true }) })
        .locator('select').selectOption({ label: 'inventory' })
      await launcher.getByRole('textbox', { name: 'dbTarget literal value', exact: true }).fill(environment)
      await launcher.getByRole('combobox', { name: 'adminMode literal value', exact: true }).selectOption(String(adminMode))
      captures.push([launcherFile, await captureBindings(page, launcher)])
      await confirm(launcher, '作成')

      await row(ids.appId).getByText('inventory', { exact: true }).click()
      await runStudioCommand(page, `run ${environment}`)
      const preview = page.getByRole('region', { name: 'Preview', exact: true })
      await preview.getByText(`DB 接続先: ${environment} / 管理操作: ${adminMode ? '表示' : '非表示'}`, { exact: true }).waitFor()
      await preview.getByRole('button', { name: 'Maximize preview' }).click()
      await page.setViewportSize({ width: 650, height: 185 })
      await page.mouse.move(0, 0)
      captures.push([previewFile, await preview.screenshot({ animations: 'disabled' })])
      await preview.getByRole('button', { name: 'Close preview' }).click()
      await page.setViewportSize({ width: 1050, height: 800 })
    }
    assert.deepEqual(errors, [], 'Studio raised an error during the launch arguments capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of captures) {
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

async function captureBindings(page, dialog) {
  await page.mouse.move(0, 0)
  const [bounds, bindings] = await Promise.all([dialog.boundingBox(), dialog.locator('.bindings-editor').boundingBox()])
  assert.ok(bounds && bindings, 'The dialog and binding row must be visible.')
  const height = Math.min(bounds.height, bindings.y + bindings.height - bounds.y + 18)
  return page.screenshot({ animations: 'disabled', clip: { ...bounds, height } })
}
