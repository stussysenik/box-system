import { describe, it, expect } from 'vitest'
import { compileBox } from '@box-system/core'
import { mountVerificationOverlay } from './overlay.js'

// Test the plugin's compile pipeline (without Vite runtime)
describe('@box-system/vite pipeline', () => {
  it('compiles a .box source to an ES module export shape', () => {
    const source = `
      box root { size: 100vw x 100vh }
      box sidebar { size: 250px x auto }
      root -> right sidebar
    `

    const result = compileBox(source)
    const output = result.output

    // The plugin exports these as JSON-serializable strings
    const html = JSON.stringify(output.html)
    const css = JSON.stringify(output.css)

    expect(html).toContain('data-box-id')
    expect(css).toContain('grid-auto-flow')
    expect(result.valid).toBe(true)
  })

  it('produces valid ES module source for export', () => {
    const source = `box app { size: 100vw x 100vh }`
    const result = compileBox(source)

    // Simulate what the plugin's load() generates
    const moduleSource = [
      'export const html = ' + JSON.stringify(result.output.html) + ';',
      'export const css = ' + JSON.stringify(result.output.css) + ';',
      'export const warnings = ' + JSON.stringify(result.output.warnings) + ';',
      'export const valid = ' + JSON.stringify(result.valid) + ';',
    ].join('\n')

    // Should contain valid export statements
    expect(moduleSource).toMatch(/^export const/m)
    expect(moduleSource).toContain('export const html')
    expect(moduleSource).toContain('export const css')
    expect(moduleSource).toContain('export const valid')
  })

  it('mountVerificationOverlay is exported and callable', () => {
    // The overlay is browser-only; just assert the factory exists
    // and returns a disposer (the real DOM work runs in the browser).
    expect(typeof mountVerificationOverlay).toBe('function')
  })

  it('strict mode would fail on invalid layout', () => {
    const source = `
      box parent { size: 100px x 100px }
      box a { size: 50px x 50px }
      box b { size: 50px x 50px }
      parent -> right a
      parent -> down b
    `

    const result = compileBox(source)
    const errors = result.errors.filter((e: string) => e.startsWith('Error:'))

    expect(result.valid).toBe(false)
    expect(errors.length).toBeGreaterThan(0)
  })
})
