import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'
import { capturePropertiesEditor } from './capture-properties-editor.mjs'
import { captureMcpGuide } from './capture-mcp-guide.mjs'
import { captureDistributionGuide } from './capture-distribution-guide.mjs'
import { captureTransferGuide } from './capture-transfer-guide.mjs'
import { captureReuseComponentsGuide } from './capture-reuse-components-guide.mjs'
import { captureStyleGuide } from './capture-style-guide.mjs'
import { captureResourcesStorageGuide } from './capture-resources-storage-guide.mjs'
import { captureSearchableListRecipe } from './capture-searchable-list-recipe.mjs'
import { captureLaunchArgumentsGuide } from './capture-launch-arguments-guide.mjs'
import { captureAppTransitionsGuide } from './capture-app-transitions-guide.mjs'
import { captureObjectTypeStateGuide } from './capture-object-type-state-guide.mjs'
import { captureBasicElementsReference } from './capture-basic-elements-reference.mjs'
import { captureOrderSummaryRetention } from './capture-order-summary-retention.mjs'
import { captureTypeDefinitionsReference } from './capture-type-definitions-reference.mjs'
import { captureValuesAndActionsReference } from './capture-values-and-actions-reference.mjs'
import { captureControlStructuresReference } from './capture-control-structures-reference.mjs'

const scene = process.argv[2] ?? 'first-project'
const scenes = new Map([
  ['first-project', captureFirstProject],
  ['build-ui', () => captureFirstProject('build-ui')],
  ['project-structure', () => captureFirstProject('project-structure')],
  ['expressions-and-scope', () => captureFirstProject('expressions-and-scope')],
  ['home-action-completion', () => captureFirstProject('home-action-completion')],
  ['properties-editor', capturePropertiesEditor],
  ['mcp', captureMcpGuide],
  ['home-mcp-edit', () => captureMcpGuide({ editExample: true })],
  ['distribute', captureDistributionGuide],
  ['distribute-revision', () => captureDistributionGuide({ revisionImages: true })],
  ['transfer', captureTransferGuide],
  ['reuse-components', captureReuseComponentsGuide],
  ['reuse-slot-content', () => captureReuseComponentsGuide({ callerSlots: true })],
  ['style', captureStyleGuide],
  ['style-parameters', () => captureStyleGuide({ parameters: true })],
  ['home-style-formula', () => captureStyleGuide({ parameters: true, homepage: true })],
  ['resources-storage', captureResourcesStorageGuide],
  ['debug-resource', () => captureResourcesStorageGuide({ recovery: true })],
  ['searchable-list', captureSearchableListRecipe],
  ['launch-arguments', captureLaunchArgumentsGuide],
  ['app-transitions', captureAppTransitionsGuide],
  ['object-type-state', captureObjectTypeStateGuide],
  ['basic-elements', () => captureBasicElementsReference(captureArea)],
  ['order-summary-retention', () => captureOrderSummaryRetention(captureArea)],
  ['type-definitions', () => captureTypeDefinitionsReference(captureArea)],
  ['values-and-actions', () => captureValuesAndActionsReference(captureArea)],
  ['control-structures', () => captureControlStructuresReference(captureArea)],
])
const capture = scenes.get(scene)
if (capture == null || process.argv.length > 3) {
  throw new Error(`Usage: npm run capture:docs -- <${[...scenes.keys()].join('|')}>`)
}

await capture()

async function captureArea(page, locators, { horizontal = 0, vertical = horizontal } = {}) {
  const bounds = await Promise.all(locators.map((locator) => locator.boundingBox()))
  assert.ok(bounds.every(Boolean), 'All screenshot targets must be visible.')
  const viewport = page.viewportSize()
  const x = Math.max(0, Math.floor(Math.min(...bounds.map((box) => box.x))) - horizontal)
  const y = Math.max(0, Math.floor(Math.min(...bounds.map((box) => box.y))) - vertical)
  const right = Math.min(viewport.width, Math.ceil(Math.max(...bounds.map((box) => box.x + box.width))) + horizontal)
  const bottom = Math.min(viewport.height, Math.ceil(Math.max(...bounds.map((box) => box.y + box.height))) + vertical)
  return page.screenshot({ animations: 'disabled', clip: { x, y, width: right - x, height: bottom - y } })
}

async function captureFirstProject(variant = 'first-project') {
  const uiGuide = variant === 'build-ui'
  const route = '/__docs-first-project'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/first-project.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: uiGuide ? 1240 : 1100, height: 1160 },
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
    const setup = await page.evaluate(() => window.populateCounter())
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const openRowMenu = (id) => row(id).click({ button: 'right', position: { x: 44, y: 16 } })
    const menuItem = (name) => page.getByRole('menu').getByText(name, { exact: true })
    const editor = (name) => page.locator(`section.dialog[aria-label="${name}"]`)
    const create = async (dialog) => {
      await dialog.getByRole('button', { name: '作成', exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    }
    const enterCode = async (scope, source, expected) => {
      const lines = scope.locator('.monaco-editor .view-line')
      await lines.first().click()
      await page.keyboard.insertText(source)
      await lines.filter({ hasText: expected }).waitFor()
      await page.mouse.move(0, 0)
      // Monaco retries initial diagnostics through 500 ms. Let the worker finish before closing its model.
      await page.waitForTimeout(750)
    }
    await page.evaluate(() => document.fonts.ready)

    await openRowMenu(setup.statesId)
    await menuItem('Add state').click()
    const state = editor('Create State')
    await state.locator('label').filter({ has: page.getByText('Id', { exact: true }) })
      .locator('input').fill('count')
    await state.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption('number')
    await state.getByRole('combobox', { name: 'Initial binding' }).selectOption('value')
    await state.getByRole('spinbutton', { name: 'Literal value' }).fill('0')
    await page.mouse.move(0, 0)
    const stateImage = await state.screenshot({ animations: 'disabled' })
    await create(state)

    await openRowMenu(setup.paragraphId)
    await menuItem('Add view').hover()
    await menuItem('Text content').click()
    const text = editor('Create Text')
    await text.getByRole('button', { name: 'Use formula' }).click()
    await text.getByRole('button', { name: 'Text formula', exact: true }).click()
    const formula = page.getByRole('dialog', { name: 'Text formula editor', exact: true })
    await enterCode(formula, 'String($state.count)', 'String($state.count)')
    await text.locator('[data-formula-status="verified"]').waitFor()
    const formulaImage = await captureArea(page, [text, formula])
    await formula.getByRole('button', { name: 'Close Text formula editor' }).click()
    await create(text)

    await openRowMenu(setup.elementsId)
    await menuItem('Add view').hover()
    await menuItem('Tag').click()
    const tag = editor('Create Tag')
    await tag.getByRole('combobox', { name: 'Tag name', exact: true }).selectOption('button')
    await tag.getByRole('tab', { name: 'Attribute', exact: true }).click()
    await tag.getByRole('button', { name: 'Add Event', exact: true }).click()
    await tag.locator('.attribute-row .suggest-input input').fill('click')
    await tag.getByText('TypeScript Action', { exact: true }).click()
    if (variant === 'home-action-completion') {
      await enterCode(tag, '$state.co', '$state.co')
      await page.keyboard.press('Control+Space')
      const suggestions = page.locator('.mebaco-monaco-overflow-layer .suggest-widget.visible')
      await suggestions.getByText('count', { exact: true }).waitFor()
      const image = await captureArea(page, [
        tag.locator('.dialog-tabs'), tag.getByText('TypeScript Action', { exact: true }),
        tag.locator('.monaco-editor .view-line').first(), suggestions,
      ], { horizontal: 18, vertical: 10 })
      assert.deepEqual(errors, [], 'Studio raised an error during event completion capture.')
      await writeScreenshots(new URL('../../homepage/public/images/', import.meta.url), [
        ['home-action-completion.png', image],
      ])
      return
    }
    await enterCode(tag, '$state.count += 1;', /\$state\.count\s*\+=\s*1;/)
    const actionImage = await tag.screenshot({ animations: 'disabled' })
    await create(tag)

    const buttonId = await page.evaluate((elementsId) => window.prepareCounterButton(elementsId), setup.elementsId)
    const buttonRow = row(buttonId)
    const buttonLabel = buttonRow.locator('.tag-label')
    const buttonKind = buttonLabel.locator('.tag-kind')
    await buttonRow.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    await buttonKind.click()
    const [buttonBounds, labelBounds] = await Promise.all([buttonRow.boundingBox(), buttonKind.boundingBox()])
    assert.ok(buttonBounds && labelBounds, 'The Counter button row must be visible.')
    // Open the menu to the right of the selected label so both remain visible.
    await buttonRow.click({
      button: 'right',
      position: { x: Math.ceil(labelBounds.x + labelBounds.width - buttonBounds.x) + 12, y: 20 },
    })
    await menuItem('Add view').hover()
    const addText = menuItem('Text content')
    await addText.hover()
    const frames = page.getByRole('menu').locator('.frame')
    const addMenuImage = await captureArea(page, [buttonKind, frames.nth(0), frames.nth(1)], {
      horizontal: 18,
      vertical: 5,
    })
    await addText.click()
    await text.getByRole('textbox', { name: 'Text', exact: true }).fill('+1')
    await create(text)

    const completed = await page.evaluate(({ statesId, paragraphId, buttonId }) => (
      window.getCounterRows(statesId, paragraphId, buttonId)
    ), { ...setup, buttonId })
    const ids = { appId: setup.appId, mainId: setup.mainId, entryId: setup.entryId, ...completed }
    for (const id of Object.values(ids)) await row(id).waitFor()
    await page.evaluate(() => document.fonts.ready)
    await row(ids.labelId).locator('.text-value').filter({ hasText: '+1' }).waitFor()
    await page.mouse.move(0, 0)
    const buttonTreeImage = await captureArea(page, [
      row(setup.elementsId).getByText('Elements', { exact: true }),
      row(setup.paragraphId).locator('.tag-label'),
      row(ids.valueId).locator('.text-label'),
      buttonLabel,
      row(ids.labelId).locator('.text-label'),
    ], { horizontal: 22, vertical: 4 })
    await tree.evaluate((element) => { element.scrollTop = 0 })
    const treeBounds = await tree.boundingBox()
    for (const id of Object.values(ids)) {
      const bounds = await row(id).boundingBox()
      assert.ok(bounds && treeBounds && bounds.y >= treeBounds.y &&
        bounds.y + bounds.height <= treeBounds.y + treeBounds.height,
      `Tutorial row ${id} is outside the screenshot's tree viewport.`)
    }
    const project = await page.screenshot({ animations: 'disabled' })
    let guideImages = null
    if (variant === 'project-structure') {
      guideImages = await captureCounterEntry(page, row, setup)
    } else if (variant === 'expressions-and-scope') {
      guideImages = await captureCounterExpressionHelp(page, row(ids.valueId))
    }

    await page.setViewportSize({ width: 860, height: 560 })
    await row(ids.appId).getByText('counter', { exact: true }).click()
    const preview = await openCommandPreview(page)
    const increment = preview.getByRole('button', { name: '+1', exact: true })
    await increment.waitFor()
    await preview.locator('p').filter({ hasText: /^0$/ }).waitFor()
    await increment.click()
    await preview.locator('p').filter({ hasText: /^1$/ }).waitFor()
    if (uiGuide) {
      await preview.getByRole('button', { name: 'Maximize preview' }).click()
      await page.setViewportSize({ width: 540, height: 185 })
    }
    await page.mouse.move(0, 0)
    const uiPreviewImage = await preview.screenshot({ animations: 'disabled' })
    for (const count of [2, 3]) {
      await increment.click()
      await preview.locator('p').filter({ hasText: new RegExp(`^${count}$`) }).waitFor()
    }
    await page.mouse.move(0, 0)
    const counter = await preview.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error while capturing the tutorial.')

    const images = new URL('../../homepage/public/images/', import.meta.url)
    if (guideImages != null) {
      await writeScreenshots(images, guideImages)
    } else if (uiGuide) {
      await writeScreenshots(images, [
        ['build-ui-add-text-menu.png', addMenuImage],
        ['build-ui-button-tree.png', buttonTreeImage],
        ['build-ui-counter-preview.png', uiPreviewImage],
      ])
    } else {
      const output = new URL('../target/docs-screenshots/first-project/', import.meta.url)
      await writeScreenshots(output, [['project-tree.png', project], ['counter-preview.png', counter]])
      await writeScreenshots(images, [
        ['first-project-create-state.png', stateImage],
        ['first-project-text-formula.png', formulaImage],
        ['first-project-click-action.png', actionImage],
      ])
    }
  } finally {
    try {
      await browser?.close()
    } finally {
      await server.close()
    }
  }
}

async function captureCounterEntry(page, row, setup) {
  for (const id of [setup.storeId, setup.elementsId]) {
    await row(id).getByRole('button', { name: 'Close node', exact: true }).click()
  }
  const entryRow = row(setup.entryId)
  const entryLabel = entryRow.getByText('Entry', { exact: true })
  await entryLabel.click()
  assert.equal(await entryRow.locator('.node-value').textContent(), 'component: [Main]')
  await page.mouse.move(0, 0)
  const treeImage = await captureArea(page, [
    setup.projectId, setup.appsId, setup.appId, setup.declaresId, setup.componentsId,
    setup.mainId, setup.storeId, setup.elementsId, setup.entryId,
  ].map((id) => row(id).locator('.node-label')), { horizontal: 45, vertical: 4 })

  await entryLabel.click({ button: 'right' })
  await page.getByRole('menu').getByText('Modify', { exact: true }).click()
  const entry = page.locator('section.dialog[aria-label="Update Entry"]')
  const component = entry.getByRole('combobox', { name: 'Component', exact: true })
  await component.waitFor()
  assert.equal(await component.locator('option:checked').textContent(), 'Main')
  const props = entry.getByText('This Component has no Value Props.', { exact: true })
  await props.waitFor()
  const [dialogBounds, propsBounds] = await Promise.all([entry.boundingBox(), props.boundingBox()])
  assert.ok(dialogBounds && propsBounds, 'The Entry dialog and Props must be visible.')
  await page.mouse.move(0, 0)
  const entryImage = await page.screenshot({
    animations: 'disabled',
    clip: { ...dialogBounds, height: propsBounds.y + propsBounds.height - dialogBounds.y + 20 },
  })
  await entry.getByRole('button', { name: '更新', exact: true }).click()
  await entry.waitFor({ state: 'hidden' })
  return [
    ['project-structure-counter-tree.png', treeImage],
    ['project-structure-entry-main.png', entryImage],
  ]
}

async function captureCounterExpressionHelp(page, textRow) {
  await textRow.click({ button: 'right', position: { x: 44, y: 16 } })
  await page.getByRole('menu').getByText('Modify', { exact: true }).click()
  const text = page.locator('section.dialog[aria-label="Update Text"]')
  await text.getByRole('button', { name: 'Text formula', exact: true }).click()
  const formula = page.getByRole('dialog', { name: 'Text formula editor', exact: true })
  const line = formula.locator('.monaco-editor .view-line')
  const original = 'String($state.count)'
  const replaceFormula = async (value) => {
    await line.click()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(value)
    await line.filter({ hasText: value }).waitFor()
  }
  const header = text.locator('.dialog-header')

  await replaceFormula('String($state.co)')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Control+Space')
  const suggestions = page.locator('.mebaco-monaco-overflow-layer .suggest-widget.visible')
  await suggestions.getByText('count', { exact: true }).waitFor()
  await page.mouse.move(0, 0)
  const completionImage = await captureArea(page, [header, formula, suggestions], { vertical: 5 })
  await page.keyboard.press('Enter')
  await line.filter({ hasText: original }).waitFor()

  await replaceFormula('String($state.coutn)')
  const invalid = text.locator('[data-formula-status="error"]')
  await invalid.waitFor()
  assert.match(await invalid.getAttribute('title'), /Property 'coutn' does not exist/)
  const typoPosition = await line.evaluate((element) => {
    const words = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let part = words.nextNode(); part != null; part = words.nextNode()) {
      const offset = part.textContent.indexOf('coutn')
      if (offset < 0) continue
      const range = document.createRange()
      range.setStart(part, offset)
      range.setEnd(part, offset + 'coutn'.length)
      const bounds = range.getBoundingClientRect()
      return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
    }
    return null
  })
  assert.ok(typoPosition, 'The misspelled State name must be visible.')
  await page.mouse.move(typoPosition.x, typoPosition.y)
  const diagnostic = page.locator('.mebaco-monaco-overflow-layer .monaco-hover')
    .filter({ hasText: /Property 'coutn' does not exist/ })
  await diagnostic.waitFor()
  const diagnosticImage = await captureArea(page, [header, formula, diagnostic], { vertical: 5 })

  await replaceFormula(original)
  await text.locator('[data-formula-status="verified"]').waitFor()
  await formula.getByRole('button', { name: 'Close Text formula editor' }).click()
  await text.getByRole('button', { name: '更新', exact: true }).click()
  await text.waitFor({ state: 'hidden' })
  return [
    ['counter-formula-state-completion.png', completionImage],
    ['counter-formula-state-diagnostic.png', diagnosticImage],
  ]
}

async function writeScreenshots(output, screenshots) {
  await mkdir(output, { recursive: true })
  for (const [name, png] of screenshots) {
    const path = new URL(name, output)
    await writeFile(path, png)
    console.log(fileURLToPath(path))
  }
}
