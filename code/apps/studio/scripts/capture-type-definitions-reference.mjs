import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function captureTypeDefinitionsReference(captureArea) {
  const route = '/__docs-type-definitions'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/object-type-state.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1240, height: 1030 }, deviceScaleFactor: 1,
      locale: 'ja-JP', colorScheme: 'light', reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (error) => {
      errors.push(error.message)
      console.error(error.message)
    })
    await page.goto(new URL(route, server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    await page.getByRole('button', { name: '新規プロジェクト', exact: true }).click({ timeout: 120000 })
    const ids = await page.evaluate(() => window.populateProfileApp('order-editor'))
    await page.evaluate(() => document.fonts.ready)

    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const namedRow = (name) => tree.getByRole('treeitem').filter({ has: page.getByText(name, { exact: true }) })
    const label = (node) => node.locator('.element-tree-label')
    const menu = page.getByRole('menu')
    const menuItem = (name) => menu.getByText(name, { exact: true })
    const openMenu = async (node) => {
      await label(node).click()
      const [itemBounds, labelBounds] = await Promise.all([node.boundingBox(), label(node).boundingBox()])
      assert.ok(itemBounds && labelBounds, 'The tree row must be visible.')
      await node.click({
        button: 'right',
        position: { x: Math.ceil(labelBounds.x + labelBounds.width - itemBounds.x) + 12, y: 16 },
      })
    }
    const editor = (title) => page.locator(`section.dialog[aria-label="${title}"]`)
    const startCreate = async (action, title, id) => {
      await menuItem(action).click()
      const dialog = editor(title)
      await dialog.locator('label').filter({ has: page.getByText('Id', { exact: true }) }).locator('input').fill(id)
      return dialog
    }
    const save = async (dialog) => {
      await dialog.getByRole('button', { name: '作成', exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    }
    const enterCode = async (scope, source) => {
      const lines = scope.locator('.monaco-editor .view-line')
      await lines.first().click()
      await page.keyboard.insertText(source)
      await lines.first().waitFor({ state: 'visible' })
      const text = await lines.allTextContents()
      assert.ok(text.join('').replace(/\s/g, '').includes(source.replace(/\s/g, '')), 'The editor must contain the example.')
    }
    const dialogImage = async (dialog) => {
      await page.mouse.move(0, 0)
      return dialog.screenshot({ animations: 'disabled' })
    }
    const setSignature = async (dialog, parameters, returnType) => {
      const structure = dialog.getByRole('region', { name: 'Signature structure' })
      const detail = dialog.getByRole('region', { name: 'Selected signature member' })
      for (const [name, type] of parameters) {
        await structure.locator('.root-row').click()
        await detail.getByRole('button', { name: 'Add Parameter', exact: true }).click()
        await detail.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
        await detail.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption(type)
      }
      await structure.locator('.return-row').click()
      await detail.getByRole('checkbox', { name: 'Void', exact: true }).uncheck()
      await detail.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption(returnType)
    }

    const constants = namedRow('Constants')
    await openMenu(constants)
    const constant = await startCreate('Add constant', 'Create Constant', 'FREE_SHIPPING_THRESHOLD')
    await constant.getByRole('checkbox', { name: 'Specify Value Type', exact: true }).check()
    await constant.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption('number')
    await enterCode(constant, '5000')
    const constantImage = await dialogImage(constant)
    await save(constant)
    const closeConstants = constants.getByRole('button', { name: 'Close node', exact: true })
    if (await closeConstants.isVisible()) await closeConstants.click()

    await openMenu(row(ids.typesId))
    await menuItem('Add union').hover()
    const typesImage = await captureArea(page, [label(namedRow('Declares')), label(row(ids.typesId)), menu.locator('.frame')], {
      horizontal: 18, vertical: 5,
    })
    const union = await startCreate('Add union', 'Create Union Type', 'OrderStatus')
    for (const status of ['draft', 'confirmed']) {
      await union.getByRole('textbox', { name: 'Literal Value', exact: true }).fill(status)
      await union.getByRole('button', { name: 'Add Literal', exact: true }).click()
    }
    const unionImage = await dialogImage(union)
    await save(union)

    await openMenu(row(ids.typesId))
    const signature = await startCreate('Add signature', 'Create Signature Type', 'PriceFormatter')
    await setSignature(signature, [['amount', 'number']], 'string')
    const signatureImage = await dialogImage(signature)
    await save(signature)

    const functions = namedRow('Functions')
    await openMenu(functions)
    const calculate = await startCreate('Add function', 'Create Function', 'calculateSubtotal')
    await calculate.getByRole('tab', { name: 'Signature', exact: true }).click()
    await setSignature(calculate, [['quantity', 'number'], ['unitPrice', 'number']], 'number')
    const functionImage = await dialogImage(calculate)
    await calculate.getByRole('tab', { name: 'Implementation', exact: true }).click()
    await calculate.getByRole('combobox', { name: 'Mode', exact: true }).selectOption('code')
    await enterCode(calculate, 'return quantity * unitPrice;')
    await save(calculate)

    await openMenu(functions)
    const formatter = await startCreate('Add function', 'Create Function', 'formatPrice')
    await formatter.getByRole('tab', { name: 'Signature', exact: true }).click()
    await formatter.getByRole('combobox', { name: 'Mode', exact: true }).selectOption('refer')
    await formatter.locator('select').filter({ has: page.locator('option').filter({ hasText: /^PriceFormatter$/ }) })
      .selectOption({ label: 'PriceFormatter' })
    await formatter.getByRole('tab', { name: 'Implementation', exact: true }).click()
    await formatter.getByRole('combobox', { name: 'Mode', exact: true }).selectOption('code')
    await enterCode(formatter, "return String(amount) + '円';")
    await save(formatter)

    await openMenu(row(ids.statesId))
    const state = await startCreate('Add state', 'Create State', 'status')
    await state.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption('named')
    await state.getByRole('combobox', { name: 'Union', exact: true }).selectOption({ label: 'OrderStatus' })
    await save(state)

    await openMenu(row(ids.paragraphId))
    await menuItem('Add view').hover()
    await menuItem('Text content').click()
    const text = editor('Create Text')
    await text.getByRole('button', { name: 'Use formula', exact: true }).click()
    const field = text.getByRole('button', { name: 'Text formula', exact: true })
    await field.click()
    const formula = page.getByRole('dialog', { name: 'Text formula editor', exact: true })
    await enterCode(formula, "$state.status + ' / ' + $fn.formatPrice($fn.calculateSubtotal(2, 3000)) + ' / 基準: ' + $const.FREE_SHIPPING_THRESHOLD")
    await field.and(page.locator('[data-formula-status="verified"]')).waitFor()
    await formula.getByRole('button', { name: 'Close Text formula editor', exact: true }).click()
    await formula.waitFor({ state: 'hidden' })
    await save(text)

    await label(row(ids.appId)).click()
    const preview = await openCommandPreview(page)
    await preview.getByText('draft / 6000円 / 基準: 5000', { exact: true }).waitFor()
    assert.deepEqual(errors, [], 'Studio raised an error during the type definitions capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['type-definitions-constant.png', constantImage],
      ['type-definitions-menu.png', typesImage],
      ['type-definitions-function.png', functionImage],
      ['type-definitions-union.png', unionImage],
      ['type-definitions-signature.png', signatureImage],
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
