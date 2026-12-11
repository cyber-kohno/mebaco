import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createStudioBrowserServer, launchStudioBrowser, openCommandPreview } from './studio-browser.mjs'
import { capturePropertiesEditor } from './capture-properties-editor.mjs'
import { captureMcpGuide } from './capture-mcp-guide.mjs'
import { captureDistributionGuide } from './capture-distribution-guide.mjs'
import { captureTransferGuide } from './capture-transfer-guide.mjs'
import { captureReuseComponentsGuide } from './capture-reuse-components-guide.mjs'
import { captureStyleGuide } from './capture-style-guide.mjs'

const scene = process.argv[2] ?? 'first-project'
const scenes = new Map([
  ['first-project', captureFirstProject],
  ['properties-editor', capturePropertiesEditor],
  ['mcp', captureMcpGuide],
  ['distribute', captureDistributionGuide],
  ['transfer', captureTransferGuide],
  ['reuse-components', captureReuseComponentsGuide],
  ['style', captureStyleGuide],
])
const capture = scenes.get(scene)
if (capture == null || process.argv.length > 3) {
  throw new Error(`Usage: npm run capture:docs -- <${[...scenes.keys()].join('|')}>`)
}

await capture()

async function captureFirstProject() {
  const route = '/__docs-first-project'
  const server = await createStudioBrowserServer(route, '/tests/docs-browser/first-project.ts')
  let browser
  try {
    await server.listen()
    console.log('Starting the headless Studio browser…')
    browser = await launchStudioBrowser()
    const page = await browser.newPage({
      viewport: { width: 1100, height: 1160 },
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
    const ids = await page.evaluate(() => window.populateCounter())
    const tree = page.getByRole('tree')
    const row = (id) => tree.locator(`[data-node-id="${id}"]`)
    for (const id of Object.values(ids)) await row(id).waitFor()
    await page.evaluate(() => document.fonts.ready)
    const treeBounds = await tree.boundingBox()
    for (const id of Object.values(ids)) {
      const bounds = await row(id).boundingBox()
      assert.ok(bounds && treeBounds && bounds.y >= treeBounds.y &&
        bounds.y + bounds.height <= treeBounds.y + treeBounds.height,
      `Tutorial row ${id} is outside the screenshot's tree viewport.`)
    }
    const project = await page.screenshot({ animations: 'disabled' })

    await page.setViewportSize({ width: 860, height: 560 })
    await row(ids.appId).getByText('counter', { exact: true }).click()
    const preview = await openCommandPreview(page)
    const increment = preview.getByRole('button', { name: '+1', exact: true })
    await increment.waitFor()
    await preview.locator('p').filter({ hasText: /^0$/ }).waitFor()
    for (const count of [1, 2, 3]) {
      await increment.click()
      await preview.locator('p').filter({ hasText: new RegExp(`^${count}$`) }).waitFor()
    }
    await page.mouse.move(0, 0)
    const counter = await preview.screenshot({ animations: 'disabled' })
    assert.deepEqual(errors, [], 'Studio raised an error while capturing the tutorial.')

    const output = new URL('../target/docs-screenshots/first-project/', import.meta.url)
    await mkdir(output, { recursive: true })
    for (const [name, png] of [['project-tree.png', project], ['counter-preview.png', counter]]) {
      const path = new URL(name, output)
      await writeFile(path, png)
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
