import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts', 'src/overlay.ts'],
  format: ['esm'],
  dts: !process.argv.includes('--watch'),
  silent: process.argv.includes('--watch'),
  clean: true,
  splitting: false,
  target: 'es2022',
  external: ['vite'],
})
