import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function captureValuesAndActionsReference(captureArea) {
  const route = '/__docs-values-and-actions'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/app-transitions.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1250, height: 1180 }, deviceScaleFactor: 1,
      locale: 'ja-JP', colorScheme: 'light', reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (error) => {
      errors.push(error.message)
      console.error(error.message)
    })
    await page.goto(new URL(route, server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    await page.getByRole('button', { name: '新規プロジェクト', exact: true }).click({ timeout: 120000 })
    const ids = await page.evaluate(() => window.populateValuesAndActions())
    await page.evaluate(() => document.fonts.ready)

    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const namedRow = (name) => tree.getByRole('treeitem').filter({ has: page.getByText(name, { exact: true }) })
    const label = (node) => node.locator('.element-tree-label')
    const menu = page.getByRole('menu')
    const menuItem = (name) => menu.getByText(name, { exact: true })
    const editor = (title) => page.locator(`section.dialog[aria-label="${title}"]`)
    const labelField = (dialog, name) => dialog.locator('label').filter({ has: page.getByText(name, { exact: true }) })
    const expand = async (node) => {
      await node.waitFor()
      const open = node.getByRole('button', { name: 'Open node', exact: true })
      if (await open.isVisible()) await open.click()
    }
    const openMenu = async (node) => {
      await label(node).click()
      const graph = page.getByRole('button', { name: 'Close Reference Graph', exact: true })
      if (await graph.isVisible()) await graph.click()
      const [bounds, labelBounds] = await Promise.all([node.boundingBox(), label(node).boundingBox()])
      assert.ok(bounds && labelBounds, 'The tree row must be visible.')
      await node.click({
        button: 'right',
        position: { x: Math.ceil(labelBounds.x + labelBounds.width - bounds.x) + 12, y: 16 },
      })
    }
    const save = async (dialog, button = '作成') => {
      await dialog.getByRole('button', { name: button, exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    }
    const enterCode = async (scope, source) => {
      const lines = scope.locator('.monaco-editor .view-line')
      await lines.first().click()
      await page.keyboard.insertText(source)
      await lines.filter({ hasText: source }).waitFor()
      // Let Monaco finish diagnostics and suggestions before the editor is closed.
      await page.waitForTimeout(750)
    }
    const captureThrough = async (dialog, lastItem) => {
      await page.mouse.move(0, 0)
      const [bounds, last] = await Promise.all([dialog.boundingBox(), lastItem.boundingBox()])
      assert.ok(bounds && last, 'The dialog and its settings must be visible.')
      return page.screenshot({ animations: 'disabled', clip: {
        ...bounds, height: Math.min(bounds.height, last.y + last.height - bounds.y + 18),
      } })
    }
    const captureTree = async (root, nodes, controls = []) => {
      return captureArea(page, [root.locator('.branch-slot'), ...nodes.map(label), ...controls], {
        horizontal: 15, vertical: 5,
      })
    }

    await expand(row(ids.storeId))
    const closeStates = row(ids.statesId).getByRole('button', { name: 'Close node', exact: true })
    if (await closeStates.isVisible()) await closeStates.click()
    await openMenu(row(ids.effectsId))
    await menuItem('Add effect').hover()
    const effectsMenuImage = await captureTree(row(ids.storeId), [row(ids.storeId), row(ids.effectsId)], [menu.locator('.frame')])
    await menuItem('Add effect').click()
    const effect = editor('Create Effect')
    await labelField(effect, 'Comment').locator('input').fill('カテゴリ切替で検索欄を空に戻す')
    const dependencies = effect.getByRole('region', { name: 'Effect dependencies' })
    await dependencies.getByRole('button', { name: 'Add', exact: true }).click()
    await dependencies.getByRole('button', { name: 'Dependency 1 formula', exact: true }).click()
    const formula = page.getByRole('dialog', { name: 'Dependency 1 formula editor', exact: true })
    await enterCode(formula, '$state.category')
    await formula.getByRole('button', { name: 'Close Dependency 1 formula editor', exact: true }).click()
    await formula.waitFor({ state: 'hidden' })
    const effectInfoImage = await captureThrough(effect, dependencies.locator('.dependency-row'))
    await effect.getByRole('tab', { name: 'Action', exact: true }).click()
    await enterCode(effect, "$state.query = '';")
    const effectActionImage = await captureThrough(effect, effect.locator('.monaco-editor .view-line').first())
    await save(effect)
    await expand(row(ids.statesId))
    await expand(row(ids.effectsId))
    await label(row(ids.storeId)).click()
    await page.mouse.move(0, 0)
    const storeImage = await captureTree(row(ids.storeId), [
      row(ids.storeId), row(ids.statesId), namedRow('category'), namedRow('query'), row(ids.effectsId), namedRow('Effect'),
    ])

    await expand(row(ids.localId))
    await expand(row(ids.localStatesId))
    await label(row(ids.localId)).click()
    await page.mouse.move(0, 0)
    const localStoreImage = await captureTree(row(ids.localId), [row(ids.localId), row(ids.localStatesId), namedRow('isOpen')])

    await openMenu(row(ids.retentionId))
    await menuItem('Add declare').hover()
    await menuItem('Variable').click()
    const variable = editor('Create Variable')
    await labelField(variable, 'Id').locator('input').fill('normalizedQuery')
    await enterCode(variable, '$state.query.trim()')
    const variableImage = await captureThrough(variable, variable.locator('.script-editor-field'))
    await save(variable)

    await openMenu(row(ids.transitionsId))
    await menuItem('Modify').click()
    const transitions = editor('Update Transitions')
    const imported = transitions.getByRole('region', { name: 'Imported transition Apps' })
    await imported.getByRole('button', { name: 'Add', exact: true }).click()
    await imported.getByRole('combobox').selectOption({ label: 'settings' })
    await save(transitions, '更新')

    await openMenu(row(ids.functionsId))
    await menuItem('Add function').click()
    const fn = editor('Create Function')
    await labelField(fn, 'Id').locator('input').fill('openSettings')
    await fn.getByRole('tab', { name: 'Implementation', exact: true }).click()
    await fn.getByRole('combobox', { name: 'Mode', exact: true }).selectOption('procedure')
    await save(fn)
    await expand(row(ids.functionsId))
    await expand(namedRow('openSettings'))

    const procedure = namedRow('Procedure')
    await openMenu(procedure)
    await menuItem('Add statement').hover()
    await menuItem('Action').click()
    const action = editor('Create Action')
    await labelField(action, 'Comment').locator('input').fill('設定を開く操作を記録')
    await enterCode(action, "$log.info('設定を開く');")
    const actionImage = await captureThrough(action, action.locator('.script-editor-field'))
    await save(action)

    await openMenu(procedure)
    await menuItem('Add statement').hover()
    await menuItem('Transition').click()
    const transition = editor('Create Transition')
    await labelField(transition, 'App').locator('select').selectOption({ label: 'settings' })
    await transition.getByRole('textbox', { name: 'section literal value', exact: true }).fill('search')
    const transitionImage = await captureThrough(transition, transition.locator('.bindings-editor'))
    await save(transition)

    await label(row(ids.homeId)).click()
    const preview = await openCommandPreview(page)
    const query = preview.getByRole('textbox', { name: '検索キーワード', exact: true })
    await page.waitForFunction(() => document.querySelector('[aria-label="Preview"] input')?.value === '')
    await query.fill('  ノート  ')
    await preview.getByText('検索条件: ノート', { exact: true }).waitFor()
    await preview.getByRole('button', { name: '文房具に切り替える', exact: true }).click()
    await page.waitForFunction(() => document.querySelector('[aria-label="Preview"] input')?.value === '')
    await preview.getByRole('button', { name: '詳細を切り替える', exact: true }).click()
    await preview.getByText('詳細: 開く', { exact: true }).waitFor()
    await preview.getByRole('button', { name: '設定を開く', exact: true }).click()
    await preview.getByText('表示セクション: search', { exact: true }).waitFor()
    assert.deepEqual(errors, [], 'Studio raised an error during the values and actions capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, image] of [
      ['values-actions-store.png', storeImage],
      ['values-actions-local-store.png', localStoreImage],
      ['values-actions-variable.png', variableImage],
      ['values-actions-action.png', actionImage],
      ['values-actions-effects-menu.png', effectsMenuImage],
      ['values-actions-effect-dependencies.png', effectInfoImage],
      ['values-actions-effect-code.png', effectActionImage],
      ['values-actions-transition.png', transitionImage],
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
