import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, runStudioCommand } from './studio-browser.mjs'

export async function captureDistributionGuide({ revisionImages = false } = {}) {
  const route = '/__docs-distribute'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/distribute.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1120, height: 700 },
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
    await page.evaluate(() => window.distributionGuide.populateLaunchers())
    const tree = page.getByRole('tree')
    const release = tree.getByRole('treeitem').filter({ has: page.getByText('Release', { exact: true }) })
    await release.getByRole('button', { name: 'Open node', exact: true }).click()
    await tree.getByText('Bundles', { exact: true }).click({ button: 'right' })
    await page.getByRole('button', { name: 'Add bundle', exact: true }).click()
    const bundle = page.locator('section.dialog[aria-label="Create Bundle"]')
    await bundle.getByRole('heading', { name: 'Create Bundle', exact: true }).waitFor()
    const field = (label) => bundle.locator('label')
      .filter({ has: page.getByText(label, { exact: true }) }).locator('input')
    await field('Id').fill('desktop')
    await field('Display name').fill('在庫ツール')
    const targets = bundle.getByRole('region', { name: 'Bundle Launchers' })
    const addLauncher = targets.getByRole('button', { name: 'Add', exact: true })
    await addLauncher.click()
    await addLauncher.click()
    const dependencies = bundle.getByRole('region', { name: 'Bundle dependency preview' })
    for (const name of ['inventory', 'reports']) {
      await dependencies.getByText(name, { exact: true }).waitFor()
    }
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(0, 0)
    const bundleImage = revisionImages ? null : await bundle.screenshot({ animations: 'disabled' })
    await bundle.getByRole('button', { name: '作成', exact: true }).click()
    await bundle.waitFor({ state: 'hidden' })

    const terminal = await runStudioCommand(page, 'build desktop')
    const success = terminal.getByText("Bundle 'desktop' was built as Revision 1.", { exact: true })
    await success.waitFor()
    const buildImage = revisionImages ? await captureThrough(page, terminal, success) : null
    await page.keyboard.press('Escape')
    await terminal.waitFor({ state: 'hidden' })

    await tree.locator('.bundle-name').filter({ hasText: /^desktop$/ }).click({ button: 'right' })
    await page.getByRole('menu').getByText('Modify', { exact: true }).click()
    const updateBundle = page.locator('section.dialog[aria-label="Update Bundle"]')
    await updateBundle.getByRole('tab', { name: 'Revision', exact: true }).click()
    const revisionField = (label) => updateBundle.locator('label')
      .filter({ has: page.getByText(label, { exact: true }) }).locator('input')
    const generation = Number(await revisionField('Generation').inputValue())
    const contentHash = await revisionField('Content hash').inputValue()
    const builtAt = await revisionField('Built at').inputValue()
    assert.equal(generation, 1)
    assert.match(contentHash, /^[a-f0-9]{64}$/i)
    assert.ok(Number.isFinite(Date.parse(builtAt)), 'The Build timestamp must be visible.')
    const revisionImage = revisionImages ? await captureThrough(page, updateBundle, revisionField('Built at')) : null
    await updateBundle.getByRole('button', { name: 'キャンセル', exact: true }).click()
    await updateBundle.waitFor({ state: 'hidden' })

    await page.keyboard.press('Control+s')
    await page.getByRole('button', { name: '保存', exact: true }).and(page.locator('button:disabled')).waitFor()
    const releaseTerminal = await runStudioCommand(page, 'release desktop')
    await releaseTerminal.getByText('Release package saved as desktop.mbcapp.', { exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await releaseTerminal.waitFor({ state: 'hidden' })
    const revision = { generation, contentHash, builtAt }
    assert.deepEqual(await page.evaluate(() => window.distributionGuide.installBundle()), {
      savedRevision: revision, packagedRevision: revision, launcherCount: 2,
    })
    await page.getByRole('tab', { name: 'クライアント', exact: true }).click()
    await page.getByRole('button', { name: '起動設定', exact: true }).click()
    const setup = page.getByRole('region', { name: 'Application launch setup' })
    const launcher = setup.getByRole('button', { name: /在庫一覧/ })
    await launcher.click()
    assert.equal(await launcher.getAttribute('aria-pressed'), 'true')
    await setup.getByText('Ready', { exact: true }).waitFor()
    assert.equal(await setup.getByRole('button', { name: 'Launch', exact: true }).isEnabled(), true)
    await page.mouse.move(0, 0)
    const setupImage = revisionImages ? null : await setup.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error during distribution guide capture.')

    const output = new URL('../../homepage/public/images/', import.meta.url)
    await mkdir(output, { recursive: true })
    const screenshots = revisionImages ? [
      ['distribution-build-success.png', buildImage],
      ['distribution-bundle-revision.png', revisionImage],
    ] : [
      ['distribution-bundle.png', bundleImage],
      ['distribution-launch-setup.png', setupImage],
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

async function captureThrough(page, panel, field) {
  await page.mouse.move(0, 0)
  const [bounds, last] = await Promise.all([panel.boundingBox(), field.boundingBox()])
  assert.ok(bounds && last, 'The Build result and its panel must be visible.')
  const height = Math.min(bounds.height, last.y + last.height - bounds.y + 18)
  return page.screenshot({ animations: 'disabled', clip: { ...bounds, height } })
}
