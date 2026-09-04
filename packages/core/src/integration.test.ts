import { describe, it, expect } from 'vitest'
import { compileBox } from './index.ts'

describe('box-system end-to-end', () => {
  it('compiles a full app shell with nested flows and constraints', () => {
    const result = compileBox(`
      box root { size: 100vw x 100vh; role: container }
      box header { size: auto x 64px }
      box sidebar { size: 280px x auto }
      box main { size: 1fr x auto }
      box card { size: auto x auto; padding: 16px }

      root -> down header
      root -> down sidebar
      sidebar -> right main
      main -> down card gap: 12px

      where card never overflow
    `)

    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)

    // HTML structure
    expect(result.output.html).toContain('class="root"')
    expect(result.output.html).toContain('class="header"')
    expect(result.output.html).toContain('class="sidebar"')
    expect(result.output.html).toContain('class="main"')
    expect(result.output.html).toContain('class="card"')

    // CSS: root flows vertically (down = column)
    expect(result.output.css).toMatch(/root \{[^}]*grid-auto-flow: column/s)

    // CSS: sidebar flows horizontally into main (right = row)
    expect(result.output.css).toMatch(/sidebar \{[^}]*grid-auto-flow: row/s)

    // CSS: gap on main
    expect(result.output.css).toMatch(/main \{[^}]*gap: 12px/s)

    // CSS: card padding
    expect(result.output.css).toMatch(/card \{[^}]*padding: 16px/s)
  })

  it('compiles a horizontal dashboard layout', () => {
    const result = compileBox(`
      box dashboard { size: 100vw x 100vh }
      box nav { size: 60px x auto }
      box content { size: 1fr x auto }
      box panel { size: 320px x auto }

      dashboard -> right nav gap: 0px
      nav -> right content
      content -> right panel
    `)

    expect(result.valid).toBe(true)
    expect(result.output.css).toMatch(/grid-auto-flow: row/s)
    expect(result.output.css).toContain('grid-auto-columns: 60px')
    expect(result.output.css).toContain('1fr')
    expect(result.output.css).toContain('320px')
  })

  it('detects mixed-direction flows in a single chain as invalid', () => {
    // A single parent with children flowing in different directions
    // violates associativity — the layout is ambiguous
    const result = compileBox(`
      box parent { size: 100px x 100px }
      box a { size: 50px x 50px }
      box b { size: 50px x 50px }

      parent -> right a
      parent -> down b
    `)

    // This SHOULD be invalid — ambiguous composition
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('Mixed flow directions'))).toBe(true)
  })

  it('parses breakpoint syntax', () => {
    const result = compileBox(`
      box app { size: 100vw x 100vh }
      box side { size: 200px x auto }
      box body { size: 1fr x auto }

      app -> right side
      side -> right body

      at tablet(768px) {
        app -> down side
        side => fill top
      }
    `)

    expect(result.valid).toBe(true)
    expect(result.document.breakpoints).toHaveLength(1)
    expect(result.document.breakpoints[0]!.name).toBe('tablet')
    expect(result.document.breakpoints[0]!.width).toBe(768)
  })

  it('round-trips: complex layout compiles without errors', () => {
    const result = compileBox(`
      box app { size: 100vw x 100vh; role: container }
      box topbar { size: auto x 48px }
      box workspace { size: auto x 1fr }
      box canvas { size: 1fr x auto }
      box toolbar { size: auto x 40px }

      app -> down topbar
      topbar -> down workspace
      workspace -> right canvas gap: 16px
      canvas -> down toolbar

      where canvas never overlap
      where toolbar never overflow
    `)

    expect(result.valid).toBe(true)
    expect(result.output.css).toContain('grid-auto-flow')
    expect(result.output.css).toContain('gap: 16px')
  })
})
