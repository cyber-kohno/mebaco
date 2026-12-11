import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { studioMcpIdentityPlugin } from '../../../release/studio-mcp.mjs'

export const createStudioBrowserServer = (route, harness) => createServer({
  configFile: false,
  root: fileURLToPath(new URL('../', import.meta.url)),
  plugins: [studioMcpIdentityPlugin(), svelte(), {
    name: 'studio-browser-page',
    configureServer(server) {
      server.middlewares.use(route, (_request, response) => {
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.end(`<!doctype html>
<html><head><meta charset="utf-8"><link rel="icon" href="data:,"></head>
<body><div id="app"></div><script type="module" src="${harness}"></script></body></html>`)
      })
    },
  }],
  resolve: { alias: { '@system': fileURLToPath(new URL('../src/system', import.meta.url)) } },
  server: { host: '127.0.0.1', port: 0 },
  optimizeDeps: {
    noDiscovery: true,
    include: ['svelte', 'svelte/store', 'svelte/reactivity', 'jszip', 'typescript', 'monaco-editor'],
  },
})

export const launchStudioBrowser = async () => {
  const { chromium } = await import(process.env.MEBACO_PLAYWRIGHT_MODULE || 'playwright')
  return chromium.launch({
    headless: true,
    channel: process.env.MEBACO_TEST_BROWSER_CHANNEL || 'msedge',
  })
}

export const runStudioCommand = async (page, command) => {
  await page.keyboard.press('t')
  const terminal = page.getByRole('dialog', { name: 'Mebaco terminal' })
  await terminal.getByRole('textbox', { name: 'Terminal input' }).focus()
  await page.keyboard.type(command)
  await page.keyboard.press('Enter')
  return terminal
}

export const openCommandPreview = async (page) => {
  await runStudioCommand(page, 'run')
  return page.getByRole('region', { name: 'Preview', exact: true })
}
