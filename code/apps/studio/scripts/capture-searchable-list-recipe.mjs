import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

const allFruit = ['りんご', '青りんご', 'みかん', 'バナナ']
const emptyMessage = '該当する果物がありません。'

export async function captureSearchableListRecipe() {
  const route = '/__docs-searchable-list'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/searchable-list.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1100, height: 820 },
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
    const ids = await page.evaluate(() => window.populateSearchableList())
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const openEditor = async (id, title) => {
      await row(id).click({ button: 'right', position: { x: 44, y: 16 } })
      await page.getByRole('menu').getByText('Modify', { exact: true }).click()
      return page.locator(`section.dialog[aria-label="${title}"]`)
    }
    const closeEditor = async (dialog) => {
      await dialog.getByRole('button', { name: 'キャンセル', exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    }
    const waitForCode = async (dialog, source) => {
      await dialog.locator('.monaco-editor .view-line').filter({ hasText: source }).waitFor()
    }
    await page.evaluate(() => document.fonts.ready)

    const tag = await openEditor(ids.inputId, 'Update Tag')
    await tag.getByRole('tab', { name: 'Attribute', exact: true }).click()
    const event = tag.locator('.attribute-row').filter({ hasText: 'TypeScript Action' })
    assert.equal(await event.locator('.suggest-input input').inputValue(), 'input')
    await waitForCode(tag, '$state.query = $event.target.value')
    await event.scrollIntoViewIfNeeded()
    await page.mouse.move(0, 0)
    const actionImage = await tag.screenshot({ animations: 'disabled' })
    await closeEditor(tag)

    const loop = await openEditor(ids.loopId, 'Update Loop')
    assert.equal(await loop.getByRole('combobox', { name: 'Mode', exact: true }).inputValue(), 'collection')
    await waitForCode(loop, '$var.matches')
    await page.mouse.move(0, 0)
    const loopImage = await loop.screenshot({ animations: 'disabled' })
    await closeEditor(loop)

    const branch = await openEditor(ids.ifId, 'Update If')
    await waitForCode(branch, '$var.matches.length === 0')
    const [dialogBounds, codeBounds] = await Promise.all([
      branch.boundingBox(), branch.locator('.script-editor-field').boundingBox(),
    ])
    assert.ok(dialogBounds && codeBounds, 'The If editor and condition must be visible.')
    await page.mouse.move(0, 0)
    const ifImage = await page.screenshot({
      animations: 'disabled',
      clip: { ...dialogBounds, height: codeBounds.y + codeBounds.height - dialogBounds.y + 16 },
    })
    await closeEditor(branch)

    await row(ids.appId).getByText('fruit-search', { exact: true }).click()
    const preview = await openCommandPreview(page)
    const search = preview.getByRole('textbox', { name: '果物を検索' })
    const entries = preview.getByRole('listitem')
    const noMatches = preview.getByText(emptyMessage, { exact: true })
    const expectFruit = async (expected) => {
      await page.waitForFunction(({ expected }) => {
        const rows = document.querySelectorAll('[aria-label="Preview"] li')
        return [...rows].map((row) => row.textContent.trim()).join('\n') === expected.join('\n')
      }, { expected })
      assert.deepEqual(await entries.allTextContents(), expected)
    }

    await expectFruit(allFruit)
    await preview.getByRole('button', { name: 'Maximize preview' }).click()
    await page.setViewportSize({ width: 570, height: 300 })
    await search.fill('りんご')
    await expectFruit(['りんご', '青りんご'])
    await noMatches.waitFor({ state: 'hidden' })
    await page.mouse.move(0, 0)
    const resultsImage = await preview.screenshot({ animations: 'disabled' })

    await search.fill('ぶどう')
    await expectFruit([])
    await noMatches.waitFor()
    const emptyImage = await preview.screenshot({ animations: 'disabled' })

    await search.clear()
    await expectFruit(allFruit)
    await noMatches.waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [], 'Studio raised an error during the searchable list capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['searchable-list-input-action.png', actionImage],
      ['searchable-list-loop.png', loopImage],
      ['searchable-list-if.png', ifImage],
      ['searchable-list-results.png', resultsImage],
      ['searchable-list-empty.png', emptyImage],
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
