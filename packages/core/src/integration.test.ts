import { describe, it, expect } from 'vitest'
import { compileBox, CSSFunctor, TailwindFunctor, StyleObjectFunctor } from './index.js'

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
    // May contain runtime-check warnings (expected for 'never overflow')
    expect(result.errors.every(e => !e.startsWith('Error:'))).toBe(true)

    // HTML structure with data-box-id for telemetry targeting
    expect(result.output.html).toContain('data-box-id="root"')
    expect(result.output.html).toContain('data-box-id="header"')
    expect(result.output.html).toContain('data-box-id="sidebar"')
    expect(result.output.html).toContain('class="root"')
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

  it('detects mixed-direction flows as invalid', () => {
    const result = compileBox(`
      box parent { size: 100px x 100px }
      box a { size: 50px x 50px }
      box b { size: 50px x 50px }

      parent -> right a
      parent -> down b
    `)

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

describe('functor architecture', () => {
  const source = `
    box app { size: 100vw x 100vh; role: container }
    box sidebar { size: 250px x auto }
    box main { size: 1fr x auto }
    app -> right sidebar gap: 16px
    sidebar -> right main
  `

  it('CSSFunctor emits vanilla CSS with data-box-id', () => {
    const result = compileBox(source, { functor: CSSFunctor })

    expect(result.valid).toBe(true)
    expect(result.output.css).toContain('display: grid')
    expect(result.output.css).toContain('grid-auto-flow: row')
    expect(result.output.html).toContain('data-box-id="app"')
    expect(result.output.html).toContain('data-box-id="sidebar"')
    expect(result.output.html).toContain('data-box-id="main"')
  })

  it('TailwindFunctor emits utility classes', () => {
    const result = compileBox(source, { functor: TailwindFunctor })

    expect(result.valid).toBe(true)
    expect(result.output.css).toContain('Tailwind')
    expect(result.output.html).toContain('grid')
    expect(result.output.html).toContain('grid-flow-col')
    expect(result.output.html).toContain('data-box-id="app"')
    // 16px maps to Tailwind's gap-4 (standard scale)
    expect(result.output.html).toContain('gap-4')
  })

  it('default functor is CSSFunctor', () => {
    const defaultResult = compileBox(source)
    const cssResult = compileBox(source, { functor: CSSFunctor })

    expect(defaultResult.output.css).toBe(cssResult.output.css)
    expect(defaultResult.output.html).toBe(cssResult.output.html)
  })

  it('both functors produce valid HTML structure', () => {
    const css = compileBox(source, { functor: CSSFunctor })
    const tw = compileBox(source, { functor: TailwindFunctor })

    // Both should have the same structural elements
    for (const id of ['app', 'sidebar', 'main']) {
      expect(css.output.html).toContain('data-box-id="' + id + '"')
      expect(tw.output.html).toContain('data-box-id="' + id + '"')
    }
  })

  it('StyleObjectFunctor emits React JSX with inline styles', () => {
    const result = compileBox(source, { functor: StyleObjectFunctor })

    expect(result.valid).toBe(true)
    expect(result.output.html).toContain('import React')
    expect(result.output.html).toContain('export function Layout')
    expect(result.output.html).toContain('data-box-id="app"')
    expect(result.output.html).toContain("display: 'grid'")
    expect(result.output.html).toContain('gridAutoFlow')
  })

  it('all functors handle the same IR without errors', () => {
    const functors = [CSSFunctor, TailwindFunctor, StyleObjectFunctor]
    for (const fn of functors) {
      const result = compileBox(source, { functor: fn })
      expect(result.valid).toBe(true)
      expect(result.output.html.length).toBeGreaterThan(0)
    }
  })
})
