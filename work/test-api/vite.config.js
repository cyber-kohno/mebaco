import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  plugins: [svelte()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '^/test(?:\\?|$)': {
        target: 'http://127.0.0.1:2159',
        headers: { host: 'abc.localhost:2159' },
      },
    },
  },
})
