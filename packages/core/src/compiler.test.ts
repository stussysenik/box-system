import { describe, it, expect } from 'vitest'
import { compileBox, parse } from './index.js'

describe('box-compiler', () => {
  it('parses a basic box declaration', () => {
    const doc = parse(`
      box sidebar { size: 250px x auto }
      box main { size: 1fr x auto }
    `)
    expect(doc.objects).toHaveLength(2)
    expect(doc.objects[0]!.id).toBe('sidebar')
    expect(doc.objects[1]!.id).toBe('main')
  })

  it('compiles flow relation to grid CSS', () => {
    const result = compileBox(`
      box root { size: 100vw x 100vh; role: container }
      box sidebar { size: 250px x auto }
      box main { size: 1fr x auto }
      root -> right sidebar gap: 0px
      sidebar -> right main
    `)

    expect(result.valid).toBe(true)
    expect(result.output.css).toContain('grid-auto-flow: row')
    expect(result.output.css).toContain('.sidebar')
    expect(result.output.css).toContain('.main')
  })

  it('compiles vertical flow to column grid', () => {
    const result = compileBox(`
      box app { size: 100vw x 100vh }
      box header { size: auto x 64px }
      box content { size: auto x 1fr }
      app -> down header
      header -> down content gap: 16px
    `)

    expect(result.valid).toBe(true)
    expect(result.output.css).toContain('grid-auto-flow: column')
    expect(result.output.css).toContain('gap: 16px')
  })

  it('generates semantic HTML structure', () => {
    const result = compileBox(`
      box root { size: 100vw x 100vh }
      box header { size: auto x 64px }
      root -> down header
    `)

    expect(result.output.html).toContain('class="root"')
    expect(result.output.html).toContain('class="header"')
  })

  it('flags orphan boxes as warnings', () => {
    const result = compileBox(`
      box root { size: 100vw x 100vh }
      box header { size: auto x 64px }
      box orphan { size: 100px x 100px }
      root -> down header
    `)

    // Orphan warning appears in errors array (informational, not a failure)
    expect(result.errors.some(e => e.includes('orphan'))).toBe(true)
  })

  it('reports parse errors gracefully', () => {
    const result = compileBox(`box { invalid }`)
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })
})
