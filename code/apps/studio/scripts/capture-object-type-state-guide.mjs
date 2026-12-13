import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

const name = '青井みな'

export async function captureObjectTypeStateGuide() {
  const route = '/__docs-object-type-state'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/object-type-state.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1120, height: 810 },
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
    const ids = await page.evaluate(() => window.populateProfileApp())
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const openMenu = (id) => row(id).click({ button: 'right', position: { x: 44, y: 16 } })
    const menuItem = (name) => page.getByRole('menu').getByText(name, { exact: true })
    const editor = (title) => page.locator(`section.dialog[aria-label="${title}"]`)
    const idField = (dialog) => dialog.locator('label')
      .filter({ has: page.getByText('Id', { exact: true }) }).locator('input')
    const create = async (dialog) => {
      await dialog.getByRole('button', { name: '作成', exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    }
    const enterFormula = async (field, label, source) => {
      await field.click()
      const formula = page.getByRole('dialog', { name: `${label} editor`, exact: true })
      await formula.locator('.monaco-editor .view-line').first().click()
      await page.keyboard.insertText(source)
      await field.and(page.locator('[data-formula-status="verified"]')).waitFor()
      await formula.getByRole('button', { name: `Close ${label} editor`, exact: true }).click()
      await formula.waitFor({ state: 'hidden' })
    }
    await page.evaluate(() => document.fonts.ready)

    await openMenu(ids.typesId)
    await menuItem('Add object').click()
    const type = editor('Create Object Type')
    await idField(type).fill('UserProfile')
    await type.getByRole('button', { name: 'Add Property', exact: true }).click()
    await type.getByRole('region', { name: 'Object structure' }).getByText('property0', { exact: true }).click()
    const property = type.getByRole('region', { name: 'Selected property' })
    await property.getByRole('textbox', { name: 'Name', exact: true }).fill('name')
    await property.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption('string')
    assert.equal(await property.getByRole('checkbox', { name: 'Optional', exact: true }).isChecked(), false)
    assert.equal(await property.getByRole('checkbox', { name: 'Nullable', exact: true }).isChecked(), false)
    await page.mouse.move(0, 0)
    const typeImage = await type.screenshot({ animations: 'disabled' })
    await create(type)

    await openMenu(ids.statesId)
    await menuItem('Add state').click()
    const state = editor('Create State')
    await idField(state).fill('profile')
    await state.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption('reference')
    const objectType = state.getByRole('combobox', { name: 'Object Type 1', exact: true })
    await objectType.selectOption({ label: 'UserProfile' })
    await state.getByRole('combobox', { name: 'Initial binding', exact: true }).selectOption('value')
    const initial = state.getByRole('button', { name: 'Initial value formula', exact: true })
    await enterFormula(initial, 'Initial value formula', `({ name: '${name}' })`)
    await page.mouse.move(0, 0)
    const [bounds, field] = await Promise.all([state.boundingBox(), initial.boundingBox()])
    assert.ok(bounds && field, 'The State editor and its Initial settings must be visible.')
    const stateImage = await page.screenshot({
      animations: 'disabled',
      clip: { ...bounds, height: Math.min(bounds.height, field.y + field.height - bounds.y + 24) },
    })
    await create(state)

    await openMenu(ids.paragraphId)
    await menuItem('Add view').hover()
    await menuItem('Text content').click()
    const text = editor('Create Text')
    await text.getByRole('button', { name: 'Use formula' }).click()
    await enterFormula(text.getByRole('button', { name: 'Text formula', exact: true }), 'Text formula', '$state.profile.name')
    await create(text)

    await row(ids.appId).getByText('profile-demo', { exact: true }).click()
    const preview = await openCommandPreview(page)
    await preview.getByText(name, { exact: true }).waitFor()
    await preview.getByRole('button', { name: 'Maximize preview' }).click()
    await page.setViewportSize({ width: 550, height: 175 })
    await page.mouse.move(0, 0)
    const previewImage = await preview.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error during the Object Type capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [fileName, image] of [
      ['object-type-profile-definition.png', typeImage],
      ['object-type-profile-state.png', stateImage],
      ['object-type-profile-preview.png', previewImage],
    ]) {
      const file = new URL(fileName, output)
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
