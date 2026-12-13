import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function captureControlStructuresReference(captureArea) {
  const route = '/__docs-control-structures'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/control-structures.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1290, height: 1040 }, deviceScaleFactor: 1,
      locale: 'ja-JP', colorScheme: 'light', reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (error) => {
      errors.push(error.message)
      console.error(error.message)
    })
    await page.goto(new URL(route, server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    await page.getByRole('button', { name: '新規プロジェクト', exact: true }).click({ timeout: 120000 })
    const ids = await page.evaluate(() => window.populateControlStructures())
    await page.evaluate(() => document.fonts.ready)

    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const label = (node) => node.locator('.element-tree-label')
    const focusTree = async (id) => {
      await page.evaluate((target) => window.focusControlStructure(target), id)
      await row(id).waitFor()
      await label(row(id)).click()
      const graph = page.getByRole('button', { name: 'Close Reference Graph', exact: true })
      if (await graph.isVisible()) await graph.click()
    }
    const captureTree = async (id) => {
      await focusTree(id)
      const nodes = await tree.getByRole('treeitem').all()
      await page.mouse.move(0, 0)
      return captureArea(page, [row(id).locator('.branch-slot'), ...nodes.map(label)], { horizontal: 16, vertical: 4 })
    }
    const captureEditor = async (id, title, code) => {
      await label(row(id)).click({ button: 'right' })
      await page.getByRole('menu').getByText('Modify', { exact: true }).click()
      const dialog = page.locator(`section.dialog[aria-label="${title}"]`)
      await dialog.waitFor()
      const field = dialog.locator('.script-editor-field')
      if (code != null) {
        await dialog.locator('.monaco-editor .view-line').filter({ hasText: code }).waitFor()
      }
      await page.mouse.move(0, 0)
      const [bounds, editorBounds] = await Promise.all([dialog.boundingBox(), code == null ? null : field.boundingBox()])
      assert.ok(bounds, `${title} must be visible.`)
      const image = await page.screenshot({ animations: 'disabled', clip: {
        ...bounds,
        height: editorBounds
          ? Math.min(bounds.height, editorBounds.y + editorBounds.height - bounds.y + 16)
          : Math.min(bounds.height, 220),
      } })
      await dialog.getByRole('button', { name: 'キャンセル', exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
      return image
    }

    const stockTree = await captureTree(ids.conditionalId)
    const ifImage = await captureEditor(ids.ifId, 'Update If', '$state.stock === 0')
    const elseIfImage = await captureEditor(ids.lowId, 'Update Else If', '$state.stock <= 3')

    const switchTree = await captureTree(ids.switchId)
    const switchImage = await captureEditor(ids.switchId, 'Update Switch', '$state.delivery')
    const caseImage = await captureEditor(ids.pickupId, 'Update Case')

    const procedureTree = await captureTree(ids.feeId)
    const blockImage = await captureEditor(ids.blockId, 'Update Block')
    const controlIfImage = await captureEditor(ids.freeId, 'Update If', "$args.amount >= 5000 && $args.method === 'courier'")
    const controlSwitchImage = await captureEditor(ids.controlSwitchId, 'Update Switch', '$args.method')
    const returnImage = await captureEditor(ids.returnId, 'Update Return', '0')

    const promiseTree = await captureTree(ids.loadId)
    const promiseImage = await captureEditor(ids.promiseId, 'Update Promise', '$args.fail')
    const thenImage = await captureEditor(ids.thenActionId, 'Update Action', '$state.estimateMessage = $var.estimate;')
    const catchImage = await captureEditor(ids.catchId, 'Update Promise Catch')

    await page.evaluate(() => window.focusControlStructure(null))
    await label(row(ids.appId)).click()
    const preview = await openCommandPreview(page)
    const see = (text) => preview.getByText(text, { exact: true }).waitFor()
    const press = (name) => preview.getByRole('button', { name, exact: true }).click()
    await see('残りわずか')
    await press('在庫を0にする')
    await see('在庫切れ')
    await press('在庫を10にする')
    await see('在庫あり')
    await see('店頭で受け取る')
    await press('配送に切り替える')
    await see('配送先住所を入力してください')
    await press('受け取り方法を未選択にする')
    await see('受け取り方法を選択してください')
    await see('送料: 500円')
    await see('送料無料の例: 0円')
    await see('未対応の例: -1')
    await press('出荷予定を取得する')
    await see('出荷予定: 金曜日')
    await press('取得失敗を試す')
    await see('見積もりを取得できませんでした')
    assert.deepEqual(errors, [], 'Studio raised an error during the control structures capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['control-elements-stock-tree.png', stockTree],
      ['control-elements-if.png', ifImage],
      ['control-elements-else-if.png', elseIfImage],
      ['control-elements-switch-tree.png', switchTree],
      ['control-elements-switch.png', switchImage],
      ['control-elements-case.png', caseImage],
      ['control-elements-procedure-tree.png', procedureTree],
      ['control-elements-block.png', blockImage],
      ['control-elements-procedure-if.png', controlIfImage],
      ['control-elements-procedure-switch.png', controlSwitchImage],
      ['control-elements-return.png', returnImage],
      ['control-elements-promise-tree.png', promiseTree],
      ['control-elements-promise.png', promiseImage],
      ['control-elements-then-action.png', thenImage],
      ['control-elements-catch.png', catchImage],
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
