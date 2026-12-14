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

export async function captureStyleGuide({ parameters = false, homepage = false } = {}) {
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
    const ids = await page.evaluate((twoButtons) => window.populateStyleExample(twoButtons), parameters)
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
    const propertiesImage = parameters ? null : await editor.screenshot({ animations: 'disabled' })
    await confirm(editor, '作成')

    const tag = await openTagStyle(page, row(ids.buttonId))
    await applyPrimaryButton(page, tag)
    await confirm(tag, '更新')
    const parameterImages = parameters ? await setButtonColors(page, tree, row, ids, homepage) : []

    await page.setViewportSize({ width: 850, height: 550 })
    const preview = await openCommandPreview(page)
    await assertButtonStyle(preview, '保存する', 'rgb(37, 99, 235)')
    if (parameters) {
      await assertButtonStyle(preview, '公開する', 'rgb(21, 128, 61)')
      await preview.getByRole('button', { name: 'Maximize preview' }).click()
      await page.setViewportSize({ width: 560, height: 230 })
    }
    const previewImage = await preview.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error during Style capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    const screenshots = homepage ? parameterImages : parameters ? [...parameterImages, ['style-color-parameter-preview.png', previewImage]] : [
      ['style-properties.png', propertiesImage],
      ['style-tag-preview.png', previewImage],
    ]
    for (const [name, image] of screenshots) {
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

async function confirm(dialog, name) {
  await dialog.getByRole('button', { name, exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
}

async function openTagStyle(page, row) {
  await row.click({ button: 'right', position: { x: 44, y: 18 } })
  await page.getByRole('menu').getByText('Modify', { exact: true }).click()
  const tag = page.locator('section.dialog[aria-label="Update Tag"]')
  await tag.getByRole('tab', { name: 'Style', exact: true }).click()
  return tag
}

async function applyPrimaryButton(page, tag) {
  const applied = tag.getByRole('region', { name: 'Applied styles' })
  await applied.getByRole('button', { name: 'Add', exact: true }).click()
  await applied.getByText('Select style', { exact: true }).click()
  await page.getByRole('dialog', { name: 'Select style', exact: true })
    .getByRole('option', { name: /primary-button/ }).click()
}

async function setButtonColors(page, tree, row, ids, homepage) {
  const styleName = tree.locator('.style-name').filter({ hasText: /^primary-button$/ })
  const menu = page.getByRole('menu')
  await styleName.click({ button: 'right' })
  await menu.getByText('Use parameters', { exact: true }).click()
  await tree.getByText('Parameters', { exact: true }).click({ button: 'right' })
  await menu.getByText('Add parameter', { exact: true }).click()
  const parameter = page.locator('section.dialog[aria-label="Create Style Parameter"]')
  await parameter.locator('label').filter({ has: page.getByText('Id', { exact: true }) })
    .locator('input').fill('surface')
  await parameter.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption('color')
  assert.equal(await parameter.getByRole('checkbox', { name: 'Use Default Value' }).isChecked(), false)
  const definitionImage = await captureEditorSection(page, parameter, parameter.getByText('No default value', { exact: true }))
  await confirm(parameter, '作成')

  await styleName.click({ button: 'right' })
  await menu.getByText('Modify', { exact: true }).click()
  const style = page.locator('section.dialog[aria-label="Update Style"]')
  await style.getByRole('tab', { name: 'Properties', exact: true }).click()
  const properties = style.getByRole('region', { name: 'Style properties' })
  await properties.getByRole('button', { name: 'Default', exact: true }).click()
  const colorIndex = await properties.locator('.prop-table > .suggest-input input')
    .evaluateAll((fields) => fields.findIndex((field) => field.value === 'background-color'))
  assert.ok(colorIndex >= 0, 'The Style must define background-color.')
  await properties.locator('.value-editor').nth(colorIndex).getByRole('button', { name: 'Use formula' }).click()
  await properties.getByRole('button', { name: 'background-color formula', exact: true }).click()
  const formula = page.getByRole('dialog', { name: 'background-color formula editor', exact: true })
  await formula.locator('.monaco-editor .view-line').first().click()
  await page.keyboard.insertText('$param.surface')
  await properties.getByRole('button', { name: 'background-color formula', exact: true })
    .and(page.locator('[data-formula-status="verified"]')).waitFor()
  await formula.getByRole('button', { name: 'Close background-color formula editor' }).click()
  const formulaImage = homepage ? await captureEditorSection(page, style, properties.locator('.prop-table')) : null
  await confirm(style, '更新')

  const save = await openTagStyle(page, row(ids.buttonId))
  await setSurface(save, '#2563eb')
  await confirm(save, '更新')
  const publish = await openTagStyle(page, row(ids.publishButtonId))
  await applyPrimaryButton(page, publish)
  await setSurface(publish, '#15803d')
  const bindingImage = await captureEditorSection(page, publish, publish.locator('.parameter-list'))
  await confirm(publish, '更新')

  if (formulaImage != null) return [['home-style-formula.png', formulaImage]]
  return [
    ['style-color-parameter-definition.png', definitionImage],
    ['style-color-parameter-binding.png', bindingImage],
  ]
}

async function setSurface(tag, color) {
  const binding = tag.locator('.parameter-list')
  await binding.getByText('surface', { exact: true }).waitFor()
  await binding.getByRole('combobox').selectOption('value')
  await binding.locator('.color-value-field input[type="text"]').fill(color)
}

async function captureEditorSection(page, dialog, lastField) {
  await page.mouse.move(0, 0)
  const [bounds, last] = await Promise.all([dialog.boundingBox(), lastField.boundingBox()])
  assert.ok(bounds && last, 'The Style editor and its settings must be visible.')
  return page.screenshot({ animations: 'disabled', clip: { ...bounds, height: last.y + last.height - bounds.y + 18 } })
}

async function assertButtonStyle(preview, name, expectedColor) {
  const button = preview.getByRole('button', { name, exact: true })
  await button.waitFor()
  const appliedCss = await button.evaluate((element) => {
    const { padding, backgroundColor, color, fontSize, borderRadius } = getComputedStyle(element)
    return { padding, backgroundColor, color, fontSize, borderRadius }
  })
  assert.deepEqual(appliedCss, {
    padding: '12px', backgroundColor: expectedColor, color: 'rgb(255, 255, 255)',
    fontSize: '16px', borderRadius: '8px',
  })
}
