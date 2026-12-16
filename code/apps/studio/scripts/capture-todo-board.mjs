import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function captureTodoBoard() {
  const archive = await readFile(new URL('../../homepage/demos/todo-board/todo-board.mbc', import.meta.url))
  const server = await createStudioBrowserServer('/__todo-preview', '/tests/docs-browser/todo-board.ts')
  let browser
  try {
    await server.listen()
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1100, height: 820 }, locale: 'ja-JP', colorScheme: 'light',
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(new URL('/__todo-preview', server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    const open = page.getByRole('button', { name: 'プロジェクトを開く', exact: true })
    await open.waitFor({ timeout: 120000 })
    await page.evaluate((bytes) => window.setProjectBytes(bytes), [...archive])
    await open.click()
    await page.getByRole('tree').waitFor()
    const setup = await page.evaluate(() => window.frameTodoBoard())
    await page.setViewportSize({ width: 1100, height: 1200 })
    await page.evaluate((id) => window.expandTodoBoard(id), setup.mainId)
    const tree = page.getByRole('tree')
    await tree.getByText('TaskRow', { exact: true }).first().waitFor()
    await page.mouse.move(0, 0)
    const treeImage = await page.screenshot({ animations: 'disabled' })
    await page.setViewportSize({ width: 1500, height: 900 })
    const preview = await openCommandPreview(page)
    await preview.getByRole('heading', { name: 'チーム ToDo ボード' }).waitFor()
    await preview.getByText('未完了 2 件 / 全 3 件', { exact: true }).waitFor()
    const input = preview.getByRole('textbox', { name: '新しいタスク' })
    const checkboxes = preview.getByRole('checkbox')
    await assert.equal(await checkboxes.count(), 3)
    await page.mouse.move(0, 0)
    // Keep the development tree visible beside the real Preview in the documentation capture.
    const captureLayout = await page.addStyleTag({ content: `
      .runtime-dialog:not(.maximized) {
        left: 48%; top: 72px; width: 50%; height: 700px;
      }
    ` })
    const screenshot = await page.screenshot({ animations: 'disabled' })
    await captureLayout.evaluate((element) => element.remove())
    await input.fill('操作確認用タスク')
    await preview.getByRole('button', { name: '追加', exact: true }).click()
    await preview.getByText('操作確認用タスク', { exact: true }).waitFor()
    assert.equal(await checkboxes.count(), 4)
    await checkboxes.last().check()
    await preview.getByRole('button', { name: '完了', exact: true }).click()
    await preview.getByText('操作確認用タスク', { exact: true }).waitFor()
    assert.equal(await checkboxes.count(), 2)
    await preview.getByRole('button', { name: '削除', exact: true }).last().click()
    assert.equal(await checkboxes.count(), 1)
    await preview.getByRole('button', { name: '未完了', exact: true }).click()
    assert.equal(await checkboxes.count(), 2)
    assert.deepEqual(errors, [])
    await writeFile(new URL('../../homepage/public/images/todo-board-preview.png', import.meta.url), screenshot)
    await writeFile(new URL('../../homepage/public/images/concept-todo-tree.png', import.meta.url), treeImage)
    console.log('Todo Board: preview, add, complete, filter and delete verified.')
  } finally {
    await browser?.close()
    await server.close()
  }
}
