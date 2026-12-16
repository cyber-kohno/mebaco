import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createStudioBrowserServer, launchStudioBrowser } from './studio-browser.mjs'

export async function captureStudioNavigation() {
  const route = '/__docs-studio-navigation'
  const archive = await readFile(new URL('../../homepage/demos/todo-board/todo-board.mbc', import.meta.url))
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/todo-board.ts')
  let browser
  try {
    await server.listen()
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1100, height: 760 },
      locale: 'ja-JP',
      colorScheme: 'light',
      reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(new URL(route, server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    const openProject = page.getByRole('button', { name: 'プロジェクトを開く', exact: true })
    await openProject.waitFor({ timeout: 120000 })
    await page.evaluate((bytes) => window.setProjectBytes(bytes), [...archive])
    await openProject.click()
    await page.getByRole('tree').waitFor()
    const setup = await page.evaluate(() => window.frameTodoBoard())
    await page.evaluate(() => document.fonts.ready)
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    const save = async (name) => {
      await page.mouse.move(0, 0)
      await writeFile(new URL(name, output), await page.screenshot({ animations: 'disabled' }))
    }

    const closeGraph = page.getByRole('button', { name: 'Close Reference Graph' })
    if (await closeGraph.isVisible()) await closeGraph.click()
    await row(setup.mainId).click()
    await save('studio-tree-full.png')
    await page.keyboard.press('q')
    const path = page.getByRole('navigation', { name: 'Ancestor path' })
    await path.getByRole('button', { name: new RegExp(`Node ${setup.mainId},`) }).waitFor()
    await row(setup.mainId).waitFor()
    await save('studio-tree-root.png')
    if (!(await closeGraph.isVisible())) await page.keyboard.press('r')
    const graph = page.getByRole('complementary', { name: 'Reference Graph' })
    await graph.getByText('References', { exact: true }).waitFor()
    await graph.getByRole('button', { name: /Navigate to node-/ }).first().waitFor()
    await save('studio-reference-graph.png')
    await row(setup.paragraphId).click()
    await graph.getByText('Dependencies', { exact: true }).waitFor()
    await graph.getByRole('button', { name: /Navigate to node-/ }).first().waitFor()
    await save('studio-reference-dependencies.png')
    await closeGraph.click()
    await row(setup.paragraphId).click()
    await page.keyboard.press('Control+p')
    const elementSearch = page.getByRole('dialog', { name: 'Search elements' })
    const saveSearch = async (name, height) => {
      await page.mouse.move(0, 0)
      await writeFile(new URL(name, output), await page.screenshot({
        animations: 'disabled', clip: { x: 0, y: 0, width: 960, height },
      }))
    }
    await elementSearch.getByRole('option').first().waitFor()
    await saveSearch('studio-search-element-all.png', 330)
    await elementSearch.getByRole('textbox').fill('task')
    await elementSearch.getByRole('option').getByText('TaskRow', { exact: true }).waitFor()
    assert.ok(await elementSearch.getByRole('option').count() > 1)
    await saveSearch('studio-search-element.png', 240)
    await elementSearch.getByRole('textbox').fill('!task')
    await elementSearch.getByRole('option').getByText('task', { exact: true }).waitFor()
    await saveSearch('studio-search-element-exact.png', 180)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+n')
    const nodeSearch = page.getByRole('dialog', { name: 'Search nodes by node ID' })
    await nodeSearch.getByRole('textbox').fill(String(setup.rowId))
    await nodeSearch.getByRole('option').first().waitFor()
    await saveSearch('studio-search-node.png', 150)
    assert.deepEqual(errors, [])
    console.log('Captured Studio tree, display root and Reference Graph.')
  } finally {
    await browser?.close()
    await server.close()
  }
}
