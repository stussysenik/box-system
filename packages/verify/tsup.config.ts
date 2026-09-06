import { defineConfig } from 'tsup'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    browser: 'src/browser-entry.ts',
  },
  format: ['esm'],
  dts: !process.argv.includes('--watch'),
  silent: process.argv.includes('--watch'),
  clean: true,
  splitting: false,
  target: 'es2022',
  external: ['playwright-core'],
})
