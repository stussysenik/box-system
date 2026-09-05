// ============================================================
// BOX SYSTEM — Hub dev server
//
// The hub DOGFOODS the engine: its own shell is a .box layout
// compiled by the box() plugin, and it mounts live interactive
// panels for each subsystem into the `stage` area.
//
// Workspace packages are aliased to their SOURCE (not dist) so
// edits to any subsystem show up live in the hub with no build
// step. Vite transpiles the TS on the fly.
// ============================================================

import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { box } from '@box-system/vite'

const root = resolve(__dirname, '../..')

export default defineConfig({
  // Pin root to this config file's directory explicitly. The
  // backgrounded dev server can inherit an unpredictable CWD from
  // the sandbox, so we never rely on "where vite was launched" —
  // absolute root makes index.html resolve regardless.
  root: resolve(__dirname),

  // Aliase each workspace package to its source entry. This is
  // what lets the hub import @box-system/* in-browser and see
  // live edits without a build step.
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

  // Every @box-system/* package is aliased to source above, so none
  // of them should be pre-bundled by the optimizer. Excluding them
  // also stops the optimizer walking into verify's transitive
  // playwright-core dep (whose chromium-bidi subpath won't bundle).
  optimizeDeps: {
    exclude: ['@box-system/core', '@box-system/ingest', '@box-system/telemetry', '@box-system/vite'],
  },

  plugins: [
    box({
      functor: undefined,
      strict: false,
      overlay: false, // the hub mounts its own overlay control per-panel
    }),
  ],

  server: {
    port: 4321,
    open: false,
  },
})
