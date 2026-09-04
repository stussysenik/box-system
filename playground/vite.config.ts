import { defineConfig } from 'vite'

export default defineConfig({
  root: '.',
  publicDir: 'public',
  server: {
    port: 3000,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  // The core engine is pure TS with no deps — optimizeDeps not needed
  optimizeDeps: {
    include: ['@box-system/core', '@box-system/telemetry'],
  },
})
