import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, runStudioCommand } from './studio-browser.mjs'

export async function captureTransferGuide() {
  const route = '/__docs-transfer'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/transfer.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1000, height: 840 },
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
    await page.evaluate(() => window.transferGuide.populateSource())
    const transfer = async (file, command, outcome) => {
      await page.evaluate((name) => window.transferGuide.chooseArchive(name), file)
      const terminal = await runStudioCommand(page, command)
      await terminal.getByText(outcome).waitFor()
      await page.keyboard.press('Escape')
      await terminal.waitFor({ state: 'hidden' })
    }
    await transfer('main.mbcexp', 'export app main', "Exported App 'main' and its dependencies.")
    await transfer('library.mbcexp', 'export common-declare', 'Exported 3 Common / Declares definitions.')

    const screenshots = []
    for (const { file, command, outcome, root, labels, name } of [
      {
        file: 'main.mbcexp',
        command: 'import app',
        outcome: /^Imported App 'main' \(1 App\(s\),/,
        root: 'apps',
        labels: ['main', 'Main', 'SummaryCard'],
        name: 'transfer-app-tree.png',
      },
      {
        file: 'library.mbcexp',
        command: 'import common-declare',
        outcome: 'Imported 3 Common / Declares definitions.',
        root: 'common',
        labels: ['pageTitle', 'card', 'SummaryCard'],
        name: 'transfer-common-declares.png',
      },
    ]) {
      await page.evaluate(() => window.transferGuide.startDestination())
      await transfer(file, command, outcome)
      await page.evaluate((section) => window.transferGuide.frameImportedTree(section), root)
      const tree = page.getByRole('tree')
      const bounds = await tree.boundingBox()
      for (const label of labels) {
        const row = tree.getByText(label, { exact: true }).first()
        await row.waitFor()
        const labelBounds = await row.boundingBox()
        assert.ok(bounds && labelBounds && labelBounds.y + labelBounds.height <= bounds.y + bounds.height,
          `'${label}' is outside the visible transfer tree.`)
      }
      await page.evaluate(() => document.fonts.ready)
      await page.mouse.move(0, 0)
      const lastRow = await tree.getByRole('treeitem').last().boundingBox()
      assert.ok(lastRow, 'The expanded tree has no visible rows.')
      screenshots.push([name, await page.screenshot({
        animations: 'disabled',
        clip: { x: 0, y: 0, width: 1000, height: Math.min(840, Math.ceil(lastRow.y + lastRow.height + 12)) },
      })])
    }
    assert.deepEqual(errors, [], 'Studio raised an error during transfer guide capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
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
