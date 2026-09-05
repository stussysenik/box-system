import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts', 'src/overlay.ts'],
  format: ['esm'],
  dts: true,
  clean: true,
  splitting: false,
  target: 'es2022',
  external: ['vite'],
})
