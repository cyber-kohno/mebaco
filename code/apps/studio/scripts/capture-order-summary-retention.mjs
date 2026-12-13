import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function captureOrderSummaryRetention(captureArea) {
  const route = '/__docs-order-summary'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/order-summary.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1240, height: 1240 },
      deviceScaleFactor: 1, locale: 'ja-JP', colorScheme: 'light', reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(new URL(route, server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    await page.getByRole('button', { name: '新規プロジェクト', exact: true }).click({ timeout: 120000 })
    const ids = await page.evaluate(() => window.populateOrderSummary())
    await page.evaluate(() => document.fonts.ready)

    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const label = (node) => node.locator('.element-tree-label')
    const namedRows = (name) => tree.getByRole('treeitem').filter({ has: page.getByText(name, { exact: true }) })
    const closeGraph = page.getByRole('button', { name: 'Close Reference Graph', exact: true })
    const menu = page.getByRole('menu')
    const orderOption = (name) => menu.getByText(name, { exact: true })
    const openOrderMenu = async () => {
      const [itemBounds, labelBounds] = await Promise.all([row(ids.orderId).boundingBox(), label(row(ids.orderId)).boundingBox()])
      assert.ok(itemBounds && labelBounds, 'The order row must be visible.')
      await row(ids.orderId).click({
        button: 'right',
        position: { x: Math.ceil(labelBounds.x + labelBounds.width - itemBounds.x) + 12, y: 16 },
      })
    }
    const captureTree = async (nodes) => {
      if (await closeGraph.isVisible()) await closeGraph.click()
      await row(ids.conditionalId).scrollIntoViewIfNeeded()
      await page.mouse.move(0, 0)
      return captureArea(page, [row(ids.elementsId).locator('.branch-slot'), ...nodes.map(label)], {
        horizontal: 10, vertical: 2,
      })
    }
    const captureMenu = async (action, nodes) => {
      await orderOption(action).hover()
      return captureArea(page, [row(ids.elementsId).locator('.branch-slot'), ...nodes.map(label), menu.locator('.frame')], {
        horizontal: 14, vertical: 5,
      })
    }
    const verifyPreview = async () => {
      await label(row(ids.orderId)).click()
      const preview = await openCommandPreview(page)
      await preview.getByText('小計: 6000円', { exact: true }).waitFor()
      await preview.getByText('送料無料', { exact: true }).waitFor()
      await preview.getByRole('button', { name: 'Close preview', exact: true }).click()
      await preview.waitFor({ state: 'hidden' })
    }

    const leads = [ids.elementsId, ids.outerId, ids.orderId].map(row)
    const content = [ids.headingId, ids.headingTextId, ids.paragraphId, ids.subtotalTextId, ids.conditionalId].map(row)
    await label(row(ids.orderId)).click()
    const before = await captureTree([...leads, ...content])
    await verifyPreview()

    await openOrderMenu()
    const useMenu = await captureMenu('Use retention', leads)
    await orderOption('Use retention').click()
    const elements = namedRows('Elements').nth(1)
    await elements.waitFor()
    const open = elements.getByRole('button', { name: 'Open node', exact: true })
    if (await open.isVisible()) await open.click()
    const retention = namedRows('Retention').nth(1)
    const after = await captureTree([...leads, retention, elements, ...content])
    await verifyPreview()

    await openOrderMenu()
    const removeMenu = await captureMenu('Remove retention', [...leads, retention, elements])
    await orderOption('Remove retention').click()
    await elements.waitFor({ state: 'detached' })
    await retention.waitFor({ state: 'detached' })
    const restored = await captureTree([...leads, ...content])
    await verifyPreview()

    await openOrderMenu()
    await orderOption('Use retention').click()
    await retention.waitFor()
    await page.evaluate((sample) => window.applyOrderSubtotal(sample), ids)
    await verifyPreview()
    await openOrderMenu()
    await menu.waitFor()
    assert.equal(await orderOption('Remove retention').count(), 0, 'A non-empty Retention must not offer removal.')
    assert.deepEqual(errors, [], 'Studio raised an error during the order summary capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['order-summary-before-retention.png', before],
      ['order-summary-after-retention.png', after],
      ['order-summary-use-retention-menu.png', useMenu],
      ['order-summary-remove-retention-menu.png', removeMenu],
      ['order-summary-after-remove-retention.png', restored],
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
