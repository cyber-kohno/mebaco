import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { studioMcpIdentityPlugin } from '../../release/studio-mcp.mjs'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [studioMcpIdentityPlugin(), svelte()],
  resolve: {
    alias: {
      '@system': fileURLToPath(new URL('./src/system', import.meta.url)),
    },
  },
  clearScreen: false,
  publicDir: mode === 'bundle-runner' ? false : 'public',
  build: {
    outDir: mode === 'bundle-runner' ? 'dist-runner' : 'dist',
    rolldownOptions: {
      input: mode === 'bundle-runner' ? [
        fileURLToPath(new URL('./bundle-runner.html', import.meta.url)),
      ] : [
        fileURLToPath(new URL('./index.html', import.meta.url)),
        fileURLToPath(new URL('./splashscreen.html', import.meta.url)),
        fileURLToPath(new URL('./development-log.html', import.meta.url)),
      ],
    },
  },
  server: {
    host: '127.0.0.1',
    port: 1420,
    strictPort: true,
  },
}))
