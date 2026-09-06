import { defineConfig, type Plugin } from 'vite'
import { resolve } from 'node:path'
import { box } from '@box-system/vite'

const root = resolve(__dirname, '../..')

function banner(): Plugin {
  return {
    name: 'clean-banner',
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        const url = `http://localhost:${server.config.server.port}`
        console.log(`\n  box-system hub → ${url}\n`)
      })
    },
  }
}

export default defineConfig({
  root: resolve(__dirname),

  resolve: {
    alias: [
      { find: '@box-system/core', replacement: resolve(root, 'packages/core/src/index.ts') },
      { find: '@box-system/ingest/browser', replacement: resolve(root, 'packages/ingest/src/browser.ts') },
      { find: '@box-system/ingest', replacement: resolve(root, 'packages/ingest/src/index.ts') },
      { find: '@box-system/verify/browser', replacement: resolve(root, 'packages/verify/src/browser-entry.ts') },
      { find: '@box-system/verify', replacement: resolve(root, 'packages/verify/src/index.ts') },
      { find: '@box-system/telemetry', replacement: resolve(root, 'packages/telemetry/src/index.ts') },
      { find: '@box-system/vite/overlay', replacement: resolve(root, 'packages/vite/src/overlay.ts') },
    ],
  },

  optimizeDeps: {
    exclude: ['@box-system/core', '@box-system/ingest', '@box-system/telemetry', '@box-system/vite'],
  },

  plugins: [
    banner(),
    box({
      functor: undefined,
      strict: false,
      overlay: false,
    }),
  ],

  server: {
    port: 4321,
    open: false,
  },
})
