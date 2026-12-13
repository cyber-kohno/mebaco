import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser } from './studio-browser.mjs'

export async function captureBasicElementsReference(captureArea) {
  const route = '/__docs-basic-elements'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/launch-arguments.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1100, height: 800 }, deviceScaleFactor: 1,
      locale: 'ja-JP', colorScheme: 'light', reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (error) => {
      errors.push(error.message)
      console.error(error.message)
    })
    await page.goto(new URL(route, server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    await page.getByRole('button', { name: '新規プロジェクト', exact: true }).click({ timeout: 120000 })
    await page.evaluate(() => document.fonts.ready)

    const tree = page.getByRole('tree')
    const row = (name) => tree.getByRole('treeitem').filter({ has: page.getByText(name, { exact: true }) })
    const label = (name) => row(name).locator('.node-label')
    const menu = page.getByRole('menu')
    const menuItem = (name) => menu.getByText(name, { exact: true })
    const editor = (title) => page.locator(`section.dialog[aria-label="${title}"]`)
    const setOpen = async (name, open) => {
      if (await row(name).getAttribute('aria-expanded') !== String(open)) {
        await row(name).getByRole('button', { name: open ? 'Open node' : 'Close node', exact: true }).click()
      }
    }
    const fillId = (dialog, id) => dialog.locator('label')
      .filter({ has: page.getByText('Id', { exact: true }) }).locator('input').fill(id)
    const openMenu = async (name) => {
      await label(name).click()
      const [itemBounds, labelBounds] = await Promise.all([row(name).boundingBox(), label(name).boundingBox()])
      assert.ok(itemBounds && labelBounds, 'The referenced tree row must be visible.')
      await row(name).click({
        button: 'right',
        position: { x: Math.ceil(labelBounds.x + labelBounds.width - itemBounds.x) + 12, y: 16 },
      })
    }
    const captureMenu = async (action, treeLabels) => {
      await menuItem(action).hover()
      return captureArea(page, [...treeLabels, menu.locator('.frame')], { horizontal: 35, vertical: 5 })
    }
    const confirmMain = page.getByRole('alertdialog', { name: 'Main Componentを作成' })
    const createApp = async (id) => {
      await menuItem('Add app').click()
      const app = editor('Create App')
      await fillId(app, id)
      await app.getByRole('button', { name: '作成', exact: true }).click()
      await confirmMain.getByText('Main Componentを自動生成しますか？', { exact: true }).waitFor()
    }

    await page.mouse.move(0, 0)
    const projectImage = await captureArea(page,
      ['Project', 'Apps', 'Launchers', 'Release', 'Common', 'Debug'].map(label), { horizontal: 58, vertical: 5 })
    await setOpen('Common', true)
    await setOpen('Declares', true)
    const commonImage = await captureArea(page,
      ['Common', 'Declares', 'Constants', 'Styles', 'Types', 'Functions', 'Components', 'Resources', 'Assets', 'Storage'].map(label),
      { horizontal: 88, vertical: 5 })
    await setOpen('Common', false)

    await openMenu('Launchers')
    const launchersImage = await captureMenu('Add launcher', ['Project', 'Launchers'].map(label))
    await page.getByRole('button', { name: 'Close menu', exact: true }).click({ position: { x: 8, y: 8 } })
    await menu.waitFor({ state: 'hidden' })

    await openMenu('Apps')
    const appsImage = await captureMenu('Add app', ['Project', 'Apps'].map(label))
    await createApp('counter')
    await page.mouse.move(0, 0)
    const mainImage = await confirmMain.screenshot({ animations: 'disabled' })
    await confirmMain.getByRole('button', { name: 'はい', exact: true }).click()
    await confirmMain.waitFor({ state: 'hidden' })
    await setOpen('counter', true)
    await row('Entry').locator('.node-value').filter({ hasText: 'component: [Main]' }).waitFor()
    await setOpen('counter', false)

    await openMenu('Apps')
    await createApp('inventory')
    await confirmMain.getByRole('button', { name: 'はい', exact: true }).click()
    await confirmMain.waitFor({ state: 'hidden' })
    await setOpen('inventory', true)
    await setOpen('Launch', true)
    await openMenu('Arguments')
    const launchLabels = ['inventory', 'Launch', 'Arguments'].map(label)
    const argumentsImage = await captureMenu('Add argument', launchLabels)
    await menuItem('Add argument').click()
    const argument = editor('Create Launch Argument')
    await fillId(argument, 'dbTarget')
    await argument.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption('string')
    const useDefault = argument.getByRole('checkbox', { name: 'Use Default Value', exact: true })
    assert.equal(await useDefault.isChecked(), false)
    await page.mouse.move(0, 0)
    const [dialogBounds, defaultBounds] = await Promise.all([argument.boundingBox(), useDefault.boundingBox()])
    assert.ok(dialogBounds && defaultBounds, 'The Launch Argument settings must be visible.')
    const argumentImage = await page.screenshot({
      animations: 'disabled',
      clip: { ...dialogBounds, height: Math.min(dialogBounds.height, defaultBounds.y - dialogBounds.y + 45) },
    })
    await argument.getByRole('button', { name: '作成', exact: true }).click()
    await argument.waitFor({ state: 'hidden' })
    await setOpen('Arguments', true)
    await openMenu('Arguments')
    await menuItem('Add argument').click()
    await fillId(argument, 'adminMode')
    await argument.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption('boolean')
    await argument.getByRole('button', { name: '作成', exact: true }).click()
    await argument.waitFor({ state: 'hidden' })
    const argumentLabels = [row('dbTarget').locator('.state-label'), row('adminMode').locator('.state-label')]
    await argumentLabels[1].getByText('boolean', { exact: true }).waitFor()
    const closeGraph = page.getByRole('button', { name: 'Close Reference Graph', exact: true })
    if (await closeGraph.isVisible()) await closeGraph.click()
    await page.mouse.move(0, 0)
    const launchImage = await captureArea(page, [row('inventory').locator('.branch-slot'), ...launchLabels, ...argumentLabels],
      { horizontal: 10, vertical: 0 })
    assert.deepEqual(errors, [], 'Studio raised an error during the basic elements capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['reference-project-tree.png', projectImage],
      ['reference-common-tree.png', commonImage],
      ['reference-apps-add-menu.png', appsImage],
      ['reference-apps-main-confirmation.png', mainImage],
      ['reference-launchers-add-menu.png', launchersImage],
      ['reference-launch-options-tree.png', launchImage],
      ['reference-launch-arguments-add-menu.png', argumentsImage],
      ['reference-launch-argument-definition.png', argumentImage],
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
