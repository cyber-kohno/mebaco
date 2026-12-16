import { writeFile } from 'node:fs/promises'
import JSZip from 'jszip'
import { createStudioBrowserServer, launchStudioBrowser } from './studio-browser.mjs'

const server = await createStudioBrowserServer('/__todo-board', '/tests/docs-browser/todo-board.ts')
let browser
try {
  await server.listen()
  browser = await launchStudioBrowser()
  const page = await browser.newPage()
  await page.goto(new URL('/__todo-board', server.resolvedUrls.local[0]).href, { waitUntil: 'commit' })
  await page.getByRole('button', { name: '新規プロジェクト', exact: true }).click({ timeout: 120000 })
  await page.evaluate(() => window.buildTodoBoard())
  const { manifest, project } = await page.evaluate(() => window.getTodoProject())
  const zip = new JSZip()
  zip.file('manifest.json', JSON.stringify(manifest, null, 2))
  zip.file('project.json', JSON.stringify(project, null, 2))
  const output = new URL('../../homepage/demos/todo-board/todo-board.mbc', import.meta.url)
  await writeFile(output, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
  console.log(output.pathname)
} finally {
  await browser?.close()
  await server.close()
}
