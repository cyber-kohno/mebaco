import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

const pairs = [
  ['1つ目のパネル', 'こちらは最初のパネルの本文です。'],
  ['2つ目のパネル', 'こちらは別の本文です。'],
]

export async function captureReuseComponentsGuide({ callerSlots = false } = {}) {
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
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const bounds = await tree.boundingBox()
    for (const id of ids.definitionIds) {
      await row(id).waitFor()
      const rowBounds = await row(id).boundingBox()
      assert.ok(bounds && rowBounds && rowBounds.y + rowBounds.height <= bounds.y + bounds.height,
        `Panel definition row ${id} is outside the visible tree.`)
    }
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(0, 0)
    const treeImage = callerSlots ? null : await page.screenshot({ animations: 'disabled' })

    await page.setViewportSize({ width: 1050, height: 800 })
    await page.evaluate((mainId) => window.showPanelCallers(mainId), ids.mainId)
    const callerImages = await setCallerBodies(page, row, ids, callerSlots)

    await page.setViewportSize({ width: 850, height: 550 })
    const preview = await openCommandPreview(page)
    for (const [title, body] of pairs) {
      const heading = preview.getByRole('heading', { name: title, exact: true })
      await heading.waitFor()
      const paragraph = await heading.evaluate((element) => element.nextElementSibling?.textContent)
      assert.equal(paragraph, body)
      await preview.getByText(body, { exact: true }).waitFor()
    }
    const previewImage = callerSlots ? null : await preview.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error during Panel capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    const screenshots = callerSlots ? callerImages : [
      ['reuse-panel-tree.png', treeImage],
      ['reuse-panel-preview.png', previewImage],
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

async function setCallerBodies(page, row, ids, capture) {
  const menu = page.getByRole('menu')
  const item = (name) => menu.getByText(name, { exact: true })
  const label = (id) => row(id).locator('.node-label')
  const openMenu = (id) => row(id).click({ button: 'right', position: { x: 44, y: 16 } })
  const expand = async (id) => {
    if (await row(id).getAttribute('aria-expanded') === 'false') {
      await row(id).getByRole('button', { name: 'Open node', exact: true }).click()
    }
  }
  const create = async (dialog) => {
    await dialog.getByRole('button', { name: '作成', exact: true }).click()
    await dialog.waitFor({ state: 'hidden' })
  }
  const callerLabels = [label(ids.mainId), label(ids.mainElementsId)]
  let menuImage
  for (const [index, useId] of ids.useIds.entries()) {
    await openMenu(useId)
    await item('Refresh slots').click()
    const { slotsId, bodyId } = await page.evaluate((id) => window.getCallerSlot(id), useId)
    await expand(useId)
    await expand(slotsId)
    await label(bodyId).click()
    const [rowBounds, labelBounds] = await Promise.all([row(bodyId).boundingBox(), label(bodyId).boundingBox()])
    assert.ok(rowBounds && labelBounds, 'The caller Slot body must be visible.')
    await row(bodyId).click({
      button: 'right',
      position: { x: Math.ceil(labelBounds.x + labelBounds.width - rowBounds.x) + 12, y: 20 },
    })
    await item('Add view').hover()
    const addTag = item('Tag')
    if (capture && index === 0) {
      await addTag.hover()
      const frames = menu.locator('.frame')
      menuImage = await captureRegion(page, [label(ids.mainId), label(bodyId), frames.nth(0), frames.nth(1)])
    }
    await addTag.click()

    const tag = page.locator('section.dialog[aria-label="Create Tag"]')
    await tag.getByRole('combobox', { name: 'Tag name', exact: true }).selectOption('p')
    await tag.getByRole('tab', { name: 'Style', exact: true }).click()
    const applied = tag.getByRole('region', { name: 'Applied styles' })
    await applied.getByRole('button', { name: 'Add', exact: true }).click()
    await applied.getByText('Select style', { exact: true }).click()
    await page.getByRole('dialog', { name: 'Select style', exact: true })
      .getByRole('option', { name: /panel-body/ }).click()
    await create(tag)

    const paragraphId = await page.evaluate((id) => window.getCallerParagraphId(id), bodyId)
    await openMenu(paragraphId)
    await item('Add view').hover()
    await item('Text content').click()
    const text = page.locator('section.dialog[aria-label="Create Text"]')
    await text.getByRole('textbox', { name: 'Text', exact: true }).fill(pairs[index][1])
    await create(text)
    const textId = await page.evaluate((id) => window.getCallerTextId(id), paragraphId)
    const textLabel = row(textId).locator('.text-label')
    await textLabel.filter({ hasText: pairs[index][1] }).waitFor()
    callerLabels.push(label(useId), label(slotsId), label(bodyId), row(paragraphId).locator('.tag-label'), textLabel)
  }
  if (!capture) return []

  await page.mouse.move(0, 0)
  const callerTree = await captureRegion(page, callerLabels)
  return [
    ['reuse-panel-caller-slot-menu.png', menuImage],
    ['reuse-panel-caller-slot-tree.png', callerTree],
  ]
}

async function captureRegion(page, locators) {
  const bounds = await Promise.all(locators.map((locator) => locator.boundingBox()))
  assert.ok(bounds.every(Boolean), 'Caller Slot screenshot targets must be visible.')
  const viewport = page.viewportSize()
  const x = Math.max(0, Math.floor(Math.min(...bounds.map((box) => box.x))) - 22)
  const y = Math.max(0, Math.floor(Math.min(...bounds.map((box) => box.y))) - 4)
  const right = Math.min(viewport.width, Math.ceil(Math.max(...bounds.map((box) => box.x + box.width))) + 18)
  const bottom = Math.min(viewport.height, Math.ceil(Math.max(...bounds.map((box) => box.y + box.height))) + 5)
  return page.screenshot({ animations: 'disabled', clip: { x, y, width: right - x, height: bottom - y } })
}
