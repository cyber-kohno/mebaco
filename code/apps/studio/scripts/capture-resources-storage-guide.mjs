import assert from 'node:assert/strict'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview, runStudioCommand } from './studio-browser.mjs'

const message = '週末の営業時間は10時から17時です。'

export async function captureResourcesStorageGuide({ recovery = false } = {}) {
  const sampleDirectory = new URL('../target/resource-guide/', import.meta.url)
  const sample = new URL('message.txt', sampleDirectory)
  const samplePath = fileURLToPath(sample)
  await mkdir(sampleDirectory, { recursive: true })
  await writeFile(sample, message, 'utf8')

  const route = '/__docs-resources-storage'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/resources-storage.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1120, height: 750 },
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
    const checkedPaths = []
    const readPaths = []
    await page.exposeFunction('checkGuideText', async (requestedPath) => {
      assert.equal(requestedPath, samplePath, 'Studio must validate the file selected in Resource Bindings.')
      checkedPaths.push(requestedPath)
      return { status: (await stat(sample)).isFile() ? 'valid' : 'expected-file' }
    })
    await page.exposeFunction('readGuideText', async (requestedPath) => {
      assert.equal(requestedPath, samplePath, 'Studio must read the file selected in Resource Bindings.')
      readPaths.push(requestedPath)
      return readFile(sample, 'utf8')
    })
    await page.goto(new URL(route, server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    await page.getByRole('button', { name: '新規プロジェクト', exact: true }).click({ timeout: 120000 })
    const ids = await page.evaluate(() => window.populateResourceExample())
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const openMenu = (id) => row(id).click({ button: 'right', position: { x: 44, y: 16 } })
    const menuItem = (name) => page.getByRole('menu').getByText(name, { exact: true })
    const editor = (name) => page.locator(`section.dialog[aria-label="${name}"]`)
    const selectApp = () => row(ids.appId).getByText('text-reader', { exact: true }).click()
    const warning = page.getByRole('alertdialog', { name: 'リソースのパスを確認してください', exact: true })
    const confirm = async (dialog, name) => {
      await dialog.getByRole('button', { name, exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    }
    await page.evaluate(() => document.fonts.ready)

    await openMenu(ids.resourcesId)
    await menuItem('Add text file').click()
    const textResource = editor('Create Text File Resource')
    await textResource.locator('label').filter({ has: page.getByText('Id', { exact: true }) })
      .locator('input').fill('messageFile')
    assert.equal(await textResource.getByRole('combobox', { name: 'Access' }).inputValue(), 'read')
    await confirm(textResource, '作成')

    await openMenu(ids.resourceImportsId)
    await menuItem('Modify').click()
    const imports = editor('Update Resource Imports')
    const list = imports.getByRole('region', { name: 'Imported Resources' })
    await list.getByRole('button', { name: 'Add', exact: true }).click()
    const selected = list.getByRole('combobox')
    assert.equal(await selected.locator('option:checked').textContent(), 'messageFile')
    await page.mouse.move(0, 0)
    const importsImage = recovery ? null : await imports.screenshot({ animations: 'disabled' })
    await confirm(imports, '更新')

    let warningImage
    if (recovery) {
      await selectApp()
      const terminal = await runStudioCommand(page, 'run')
      await warning.getByText('messageFile — 未設定', { exact: true }).waitFor()
      assert.deepEqual(checkedPaths, [])
      assert.deepEqual(readPaths, [])
      await page.mouse.move(0, 0)
      warningImage = await warning.screenshot({ animations: 'disabled' })
      await confirm(warning, 'キャンセル')
      await terminal.getByRole('textbox', { name: 'Terminal input' }).press('Escape')
      await terminal.waitFor({ state: 'hidden' })
    }

    await openMenu(ids.bindingsId)
    await menuItem('Modify').click()
    const bindings = editor('Update Resource Bindings')
    const path = bindings.getByRole('textbox', { name: /messageFile/ })
    assert.equal(await path.inputValue(), '')
    await path.fill(samplePath)
    await path.press('Home')
    await page.mouse.move(0, 0)
    let bindingsImage
    if (recovery) {
      const [dialogBounds, pathBounds] = await Promise.all([bindings.boundingBox(), path.boundingBox()])
      assert.ok(dialogBounds && pathBounds, 'The Resource Bindings dialog and path must be visible.')
      bindingsImage = await page.screenshot({
        animations: 'disabled',
        clip: { ...dialogBounds, height: pathBounds.y + pathBounds.height - dialogBounds.y + 24 },
      })
    } else {
      bindingsImage = await bindings.screenshot({ animations: 'disabled' })
    }
    await confirm(bindings, '更新')

    await selectApp()
    const preview = await openCommandPreview(page)
    const load = preview.getByRole('button', { name: '読み込む', exact: true })
    await preview.getByText('未読み込み', { exact: true }).waitFor()
    assert.equal(await warning.count(), 0)
    assert.deepEqual(checkedPaths, [samplePath])
    await load.click()
    await preview.getByText(message, { exact: true }).waitFor()
    assert.deepEqual(readPaths, [samplePath])
    await preview.getByRole('button', { name: 'Maximize preview' }).click()
    await page.setViewportSize({ width: 640, height: 230 })
    await page.mouse.move(0, 0)
    const previewImage = await preview.screenshot({ animations: 'disabled' })
    await preview.getByRole('button', { name: 'Close preview' }).click()
    await preview.waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [], 'Studio raised an error during the Resource guide capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    const screenshots = recovery ? [
      ['debug-resource-path-warning.png', warningImage],
      ['debug-resource-path-binding.png', bindingsImage],
      ['debug-resource-preview.png', previewImage],
    ] : [
      ['resource-text-imports.png', importsImage],
      ['resource-text-debug-path.png', bindingsImage],
      ['resource-text-preview.png', previewImage],
    ]
    for (const [name, image] of screenshots) {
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
