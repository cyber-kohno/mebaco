import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'

export async function captureFirstProjectStages() {
  const server = await createStudioBrowserServer('/__first-stages', '/tests/docs-browser/first-project.ts')
  let browser
  try {
    await server.listen()
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1100, height: 820 }, locale: 'ja-JP', colorScheme: 'light', reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(15000)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    const output = new URL('../../homepage/public/images/', import.meta.url)
    const save = async (name, image) => {
      await writeFile(new URL(`first-stage-${name}.png`, output), image ?? await page.screenshot({ animations: 'disabled' }))
    }
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    const nodes = () => page.evaluate(() => window.getTutorialNodes())
    const find = async (parent, kind) => {
      const found = (await nodes()).find((node) => node.parent === parent && node.kind === kind)
      assert.ok(found, `Missing ${kind} under ${parent}`)
      return found.id
    }
    const reveal = async (id) => {
      if (await row(id).isVisible()) return
      const node = (await nodes()).find((item) => item.id === id)
      assert.ok(node?.parent != null)
      await reveal(node.parent)
      if (await row(node.parent).getAttribute('aria-expanded') === 'false') {
        await row(node.parent).getByRole('button', { name: 'Open node', exact: true }).click()
      }
      await row(id).waitFor()
    }
    const menu = async (id, label) => {
      await reveal(id)
      await row(id).click({ button: 'right', position: { x: 44, y: 16 } })
      return page.getByRole('menu').getByText(label, { exact: true })
    }
    const dialog = (title) => page.locator(`section.dialog[aria-label="${title}"]`)
    const create = async (editor) => {
      await editor.getByRole('button', { name: '作成', exact: true }).click()
      await editor.waitFor({ state: 'hidden' })
    }
    const previewWorkspace = async (name, check) => {
      await page.setViewportSize({ width: 1500, height: name === 'counter-preview' ? 1100 : 900 })
      const preview = await openCommandPreview(page)
      await check(preview)
      const layout = await page.addStyleTag({ content: `
        .runtime-dialog:not(.maximized) { left: 56%; top: 72px; width: 42%; min-width: 0; height: 680px; }
      ` })
      const bounds = await preview.boundingBox()
      assert.ok(bounds && bounds.x + bounds.width <= 1500, 'Preview must fit inside the screenshot.')
      await page.mouse.move(0, 0)
      await save(name)
      await layout.evaluate((element) => element.remove())
      return preview
    }
    const closePreview = async (preview) => {
      await preview.getByRole('button', { name: 'Close preview' }).click()
      await preview.waitFor({ state: 'hidden' })
      await page.setViewportSize({ width: 1100, height: 820 })
    }

    await page.goto(new URL('/__first-stages', server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
    const newProject = page.getByRole('button', { name: '新規プロジェクト', exact: true })
    await newProject.waitFor({ timeout: 120000 })
    await save('development-home')
    await newProject.click()
    await tree.waitFor()
    await page.evaluate(() => window.closeReferenceGraph())
    const root = (await nodes()).find((node) => node.kind === 'project').id
    const apps = await find(root, 'apps')
    await reveal(apps)
    await save('project')
    const addApp = await menu(apps, 'Add app')
    await addApp.waitFor()
    await save('add-app-menu')
    await addApp.click()
    const appEditor = dialog('Create App')
    await appEditor.locator('label').filter({ has: page.getByText('Id', { exact: true }) })
      .locator('input').fill('counter')
    await save('create-app', await appEditor.screenshot({ animations: 'disabled' }))
    await create(appEditor)
    const confirm = page.getByRole('alertdialog').filter({ hasText: 'Main Componentを自動生成しますか？' })
    await confirm.waitFor()
    await save('create-main', await confirm.screenshot({ animations: 'disabled' }))
    await confirm.getByRole('button', { name: 'はい', exact: true }).click()
    const app = await find(apps, 'app')
    const declares = await find(app, 'declares')
    const components = await find(declares, 'components')
    const main = await find(components, 'component')
    const elements = await find(main, 'elements')
    await reveal(elements)
    await row(app).click()
    await save('app-tree')
    let preview = await previewWorkspace('empty-preview', async (preview) => {
      assert.equal(await preview.locator('.runtime-body').count(), 1)
    })
    await closePreview(preview)
    const addView = await menu(elements, 'Add view')
    await addView.hover()
    const addTag = page.getByRole('menu').getByText('Tag', { exact: true })
    await addTag.waitFor()
    await save('add-tag-menu')
    await addTag.click()
    const tag = dialog('Create Tag')
    await tag.getByRole('combobox', { name: 'Tag name', exact: true }).selectOption('h1')
    await save('create-tag', await tag.screenshot({ animations: 'disabled' }))
    await create(tag)
    const heading = await find(elements, 'tag')
    const textMenu = await menu(heading, 'Add view')
    await textMenu.hover()
    await page.getByRole('menu').getByText('Text content', { exact: true }).click()
    const text = dialog('Create Text')
    await text.getByRole('textbox', { name: 'Text', exact: true }).fill('Counter')
    await create(text)

    const common = await find(root, 'common')
    const styles = await find(await find(common, 'declares'), 'styles')
    const addStyle = await menu(styles, 'Add style')
    await addStyle.waitFor()
    await save('add-style-menu')
    await addStyle.click()
    const style = dialog('Create Style')
    await style.locator('label').filter({ has: page.getByText('Id', { exact: true }) }).locator('input').fill('counter-heading')
    await style.getByRole('tab', { name: 'Properties', exact: true }).click()
    const properties = style.getByRole('region', { name: 'Style properties' })
    const inputs = properties.locator('.prop-table .suggest-input input')
    for (const [index, [property, value]] of [['font-size', '32px'], ['color', '#174d40']].entries()) {
      await properties.getByRole('button', { name: 'Add', exact: true }).click()
      await inputs.nth(index * 2).fill(property)
      await inputs.nth(index * 2 + 1).fill(value)
    }
    await properties.getByRole('button', { name: 'Default', exact: true }).click()
    await save('create-style', await style.screenshot({ animations: 'disabled' }))
    await create(style)
    await (await menu(heading, 'Modify')).click()
    const updateTag = dialog('Update Tag')
    await updateTag.getByRole('tab', { name: 'Style', exact: true }).click()
    const applied = updateTag.getByRole('region', { name: 'Applied styles' })
    await applied.getByRole('button', { name: 'Add', exact: true }).click()
    await applied.getByText('Select style', { exact: true }).click()
    await page.getByRole('dialog', { name: 'Select style', exact: true })
      .getByRole('option', { name: /counter-heading/ }).click()
    await save('apply-style', await updateTag.screenshot({ animations: 'disabled' }))
    await updateTag.getByRole('button', { name: '更新', exact: true }).click()
    await reveal(app)
    await row(app).click()
    preview = await previewWorkspace('styled-preview', async (preview) => {
      const heading = preview.getByRole('heading', { name: 'Counter' })
      await heading.waitFor()
      assert.equal(await heading.evaluate((element) => getComputedStyle(element).fontSize), '32px')
    })
    await closePreview(preview)
    const enterCode = async (scope, source, expected) => {
      const lines = scope.locator('.monaco-editor .view-line')
      await lines.first().click()
      await page.keyboard.insertText(source)
      await lines.filter({ hasText: expected }).waitFor()
    }
    const states = await find(await find(main, 'store'), 'states')
    await (await menu(states, 'Add state')).click()
    const state = dialog('Create State')
    await state.locator('label').filter({ has: page.getByText('Id', { exact: true }) }).locator('input').fill('count')
    await state.getByRole('combobox', { name: 'Value Type', exact: true }).selectOption('number')
    await state.getByRole('combobox', { name: 'Initial binding' }).selectOption('value')
    await state.getByRole('spinbutton', { name: 'Literal value' }).fill('0')
    await save('create-state', await state.screenshot({ animations: 'disabled' }))
    await create(state)

    const addChild = async (parent, label) => {
      await (await menu(parent, 'Add view')).hover()
      await page.getByRole('menu').getByText(label, { exact: true }).click()
    }
    const applyHeadingStyle = async (id) => {
      await (await menu(id, 'Modify')).click()
      const editor = dialog('Update Tag')
      await editor.getByRole('tab', { name: 'Style', exact: true }).click()
      const styles = editor.getByRole('region', { name: 'Applied styles' })
      await styles.getByRole('button', { name: 'Add', exact: true }).click()
      await styles.getByText('Select style', { exact: true }).click()
      await page.getByRole('dialog', { name: 'Select style', exact: true })
        .getByRole('option', { name: /counter-heading/ }).click()
      await editor.getByRole('button', { name: '更新', exact: true }).click()
    }
    await addChild(elements, 'Tag')
    const paragraphEditor = dialog('Create Tag')
    await paragraphEditor.getByRole('combobox', { name: 'Tag name', exact: true }).selectOption('p')
    await create(paragraphEditor)
    const paragraph = (await nodes()).find((node) => node.parent === elements && node.kind === 'tag' && node.id !== heading).id
    await applyHeadingStyle(paragraph)
    await addChild(paragraph, 'Text content')
    const valueText = dialog('Create Text')
    await valueText.getByRole('button', { name: 'Use formula' }).click()
    await valueText.getByRole('button', { name: 'Text formula', exact: true }).click()
    const formula = page.getByRole('dialog', { name: 'Text formula editor', exact: true })
    await enterCode(formula, 'String($state.count)', 'String($state.count)')
    await valueText.locator('[data-formula-status="verified"]').waitFor()
    await save('text-formula')
    await formula.getByRole('button', { name: 'Close Text formula editor' }).click()
    await create(valueText)

    await addChild(elements, 'Tag')
    const buttonEditor = dialog('Create Tag')
    await buttonEditor.getByRole('combobox', { name: 'Tag name', exact: true }).selectOption('button')
    await buttonEditor.getByRole('tab', { name: 'Attribute', exact: true }).click()
    await buttonEditor.getByRole('button', { name: 'Add Event', exact: true }).click()
    await buttonEditor.locator('.attribute-row .suggest-input input').fill('click')
    await buttonEditor.getByText('TypeScript Action', { exact: true }).click()
    await enterCode(buttonEditor, '$state.count += 1;', /\$state\.count\s*\+=\s*1;/)
    await save('click-action', await buttonEditor.screenshot({ animations: 'disabled' }))
    await create(buttonEditor)
    const button = (await nodes()).find((node) => node.parent === elements && node.kind === 'tag' && node.id !== heading && node.id !== paragraph).id
    await applyHeadingStyle(button)
    await addChild(button, 'Text content')
    const label = dialog('Create Text')
    await label.getByRole('textbox', { name: 'Text', exact: true }).fill('+1')
    await create(label)
    await row(app).click()
    preview = await previewWorkspace('counter-preview', async (preview) => {
      const button = preview.getByRole('button', { name: '+1', exact: true })
      await preview.getByText('0', { exact: true }).waitFor()
      for (let index = 0; index < 3; index++) await button.click()
      await preview.getByText('3', { exact: true }).waitFor()
    })
    await closePreview(preview)

    assert.deepEqual(errors, [])
    console.log('Captured first-project setup, styling and workspace previews.')
  } finally {
    await browser?.close()
    await server.close()
  }
}
