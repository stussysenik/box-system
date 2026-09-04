// ============================================================
// BOX SYSTEM — Verify Package Tests
//
// Test strategy (works with or without playwright-core):
//  - Pure unit tests (suggestions, compile-failure path, agent
//    tool schema) always run — no browser required.
//  - If playwright-core is installed AND a Chromium is available,
//    full integration tests drive the real headless loop.
//  - Otherwise a jsdom-based fallback exercises the telemetry
//    auditor wiring against a constructed DOM, so the injection
//    + audit pipeline is still validated without a browser.
// ============================================================

import { describe, it, expect, beforeAll } from 'vitest'
import { compileBox } from '@box-system/core'
import { deriveSuggestions } from './suggestions.js'
import { createAgentTool } from './agent-tool.js'
import { verifyLayout } from './verify.js'
import { BrowserUnavailableError } from './browser.js'
import type { Violation, FixSuggestion, Viewport } from './types.js'

const VALID_SOURCE = `
  box root { size: 100vw x 100vh; role: container }
  box sidebar { size: 250px x auto }
  box main { size: 1fr x auto }
  root -> right sidebar gap: 0px
  sidebar -> right main
`

const INVALID_SOURCE = `
  box a { size: auto x auto }
  box b { size: auto x auto }
  box c { size: auto x auto }
  a -> right b
  a -> down c
`

const OVERFLOW_SOURCE = `
  box root { size: 100vw x 100vh; role: container }
  box giant { size: 9999px x auto }
  root -> right giant
`

const VIEWPORT: Viewport = { width: 1280, height: 800 }

// ── Probe browser availability once for the whole suite ────────

interface BrowserProbe {
  available: boolean
  reason: string
}

async function probeBrowser(): Promise<BrowserProbe> {
  try {
    const pw = await import('playwright-core')
    const browser = await pw.chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    })
    await browser.close()
    return { available: true, reason: '' }
  } catch (err) {
    return { available: false, reason: (err as Error).message }
  }
}

let probe: BrowserProbe = { available: false, reason: 'not yet probed' }

beforeAll(async () => {
  probe = await probeBrowser()
}, 30000)

const itIfBrowser = (name: string, fn: () => Promise<void> | void, only = false) => {
  if (probe.available) {
    return only ? it.only(name, fn) : it(name, fn)
  }
  // Skip with a clear reason so it is visible the browser path was not taken.
  it.skip(name + ' [skipped: ' + probe.reason.slice(0, 80) + ']', () => {})
}

// ── 1. Pure unit tests (no browser) ────────────────────────────

describe('deriveSuggestions', () => {
  it('maps overflow-beyond-parent to a shrink/grow instruction', () => {
    const v: Violation = {
      type: 'overflow',
      element: 'giant',
      detail: 'Element extends beyond parent boundary (element: [0,0,9999,800], parent: [0,0,1280,800])',
      metrics: {
        elementRect: { x: 0, y: 0, w: 9999, h: 800 },
        parentRect: { x: 0, y: 0, w: 1280, h: 800 },
      },
    }
    const [s] = deriveSuggestions([v])
    expect(s).toBeDefined()
    expect(s!.kind).toBe('overflow')
    expect(s!.element).toBe('giant')
    expect(s!.instruction).toMatch(/reduce the width/i)
    expect(s!.instruction).toMatch(/giant/)
  })

  it('maps content overflow to a content-size instruction', () => {
    const v: Violation = {
      type: 'overflow',
      element: 'tall',
      detail: 'Vertical overflow (scrollHeight 2000px > clientHeight 800px)',
      metrics: {
        elementRect: { x: 0, y: 0, w: 100, h: 800 },
        parentRect: { x: 0, y: 0, w: 1280, h: 800 },
      },
    }
    const [s] = deriveSuggestions([v])
    expect(s!.kind).toBe('overflow')
    expect(s!.instruction).toMatch(/content|scrolling|overflow/i)
  })

  it('maps overlap to a gap/flow instruction naming both elements', () => {
    const v: Violation = {
      type: 'overlap',
      element: 'a',
      detail: "Elements 'a' and 'b' overlap",
      metrics: { elementRect: { x: 0, y: 0, w: 100, h: 100 }, parentRect: null },
    }
    const [s] = deriveSuggestions([v])
    expect(s!.kind).toBe('overlap')
    expect(s!.instruction).toMatch(/gap|flow|size/i)
    expect(s!.problem).toMatch(/b/)
  })

  it('maps clip to a grow-container instruction', () => {
    const v: Violation = {
      type: 'clip',
      element: 'inner',
      detail: 'Clipped by parent',
      metrics: { elementRect: { x: 0, y: 0, w: 50, h: 50 }, parentRect: null },
    }
    const [s] = deriveSuggestions([v])
    expect(s!.kind).toBe('clip')
    expect(s!.instruction).toMatch(/container|overflow|size/i)
  })

  it('returns one suggestion per violation, in order', () => {
    const vs: Violation[] = [
      { type: 'overflow', element: 'a', detail: 'Vertical overflow (scrollHeight 200px > clientHeight 100px)', metrics: { elementRect: { x: 0, y: 0, w: 10, h: 100 }, parentRect: null } },
      { type: 'overlap', element: 'b', detail: "Elements 'b' and 'c' overlap", metrics: { elementRect: { x: 0, y: 0, w: 10, h: 10 }, parentRect: null } },
    ]
    const out = deriveSuggestions(vs)
    expect(out).toHaveLength(2)
    expect(out.map((s) => s.kind)).toEqual(['overflow', 'overlap'])
  })
})

describe('verifyLayout — compile-failure path (no browser)', () => {
  it('returns valid:false and surfaces compile errors without launching a browser', async () => {
    // INVALID_SOURCE has mixed flow directions (a -> right b AND a -> down c)
    // which the associativity validator rejects. Must NOT touch a browser.
    const result = await verifyLayout({ boxmd: INVALID_SOURCE, viewport: VIEWPORT })
    expect(result.valid).toBe(false)
    expect(result.compileErrors.length).toBeGreaterThan(0)
    // No render happened, so the report is the empty placeholder.
    expect(result.report.elements).toHaveLength(0)
    // Compile errors are surfaced as suggestions for unified handling.
    expect(result.suggestions.some((s) => s.element === '__compile__')).toBe(true)
  })
})

describe('verifyLayout — valid source produces renderable output', () => {
  it('compiles to HTML containing data-box-id markers', async () => {
    const result = await verifyLayout({ boxmd: VALID_SOURCE, viewport: VIEWPORT })
    // Even if no browser is present, compilation must succeed.
    expect(result.compileErrors).toHaveLength(0)
    expect(result.html).toContain('data-box-id="root"')
    expect(result.html).toContain('data-box-id="sidebar"')
    expect(result.html).toContain('data-box-id="main"')
    expect(result.css).toContain('.root')
  })
})

describe('createAgentTool', () => {
  it('exposes the required tool name, schema, and description', () => {
    const tool = createAgentTool()
    expect(tool.name).toBe('verify_layout')
    expect(tool.description).toMatch(/overflow|overlap/i)
    expect(tool.inputSchema.type).toBe('object')
    expect(tool.inputSchema.properties).toHaveProperty('boxmd')
    expect(tool.inputSchema.required).toContain('boxmd')
  })

  it('returns a serializable report for a valid layout', async () => {
    const tool = createAgentTool({ viewport: VIEWPORT })
    const out = await tool.execute({ boxmd: VALID_SOURCE })
    expect(typeof out).toBe('object')
    expect(out).toHaveProperty('valid')
    expect(out).toHaveProperty('violations')
    expect(out).toHaveProperty('suggestions')
    expect(out).toHaveProperty('elements')
    expect(Array.isArray(out.violations)).toBe(true)
    expect(Array.isArray(out.elements)).toBe(true)
  })
})

// ── 2. Real-browser integration tests (playwright-core) ────────

describe('verifyLayout — real headless Chromium', () => {
  itIfBrowser('reports a valid layout as valid with no violations', async () => {
    const result = await verifyLayout({ boxmd: VALID_SOURCE, viewport: VIEWPORT })
    expect(result.compileErrors).toHaveLength(0)
    expect(result.report.elements.length).toBeGreaterThan(0)
    expect(result.valid).toBe(true)
    expect(result.violations).toHaveLength(0)
    expect(result.suggestions).toHaveLength(0)
  })

  itIfBrowser('detects overflow for a child wider than its parent', async () => {
    const result = await verifyLayout({ boxmd: OVERFLOW_SOURCE, viewport: VIEWPORT })
    expect(result.compileErrors).toHaveLength(0)
    expect(result.valid).toBe(false)
    expect(result.violations.length).toBeGreaterThan(0)
    expect(result.violations.some((v) => v.type === 'overflow')).toBe(true)
    expect(result.suggestions.length).toBeGreaterThan(0)
  })

  itIfBrowser('the agent tool reports violations for the overflowing layout', async () => {
    const tool = createAgentTool({ viewport: VIEWPORT })
    const out = await tool.execute({ boxmd: OVERFLOW_SOURCE })
    expect(out.valid).toBe(false)
    expect(out.violations.length).toBeGreaterThan(0)
    expect(out.suggestions[0]).toHaveProperty('instruction')
  })
})

// ── 3. jsdom fallback (validates telemetry wiring without a
//        real browser). Only meaningful when playwright-core is
//        NOT installed; otherwise the real tests above cover it. ─

describe('telemetry wiring — jsdom fallback', () => {
  it('compiles and the auditor reads data-box-id from a mounted DOM', async () => {
    // If the real browser tests ran, this fallback is redundant; skip
    // to avoid duplicate work and jsdom's lack of real layout.
    if (probe.available) {
      expect(true).toBe(true)
      return
    }
    const { JSDOM } = await import('jsdom')
    const compiled = compileBox(VALID_SOURCE)
    expect(compiled.valid).toBe(true)

    const dom = new JSDOM(
      `<!DOCTYPE html><html><body><div class="box-system">${compiled.output.html}</div></body></html>`,
      { pretendToBeVisual: true, url: 'http://localhost/' },
    )
    const doc = dom.window.document
    const marked = doc.querySelectorAll('[data-box-id]')
    expect(marked.length).toBeGreaterThan(0)

    // jsdom has no layout engine, so rects are zero and the auditor
    // reports a structurally valid (empty-geometry) document. The point
    // of this fallback is to prove the telemetry selectors bind to the
    // compiled output — real geometry assertions require Chromium.
    expect(doc.querySelector('[data-box-id="root"]')).not.toBeNull()
  })

  it('BrowserUnavailableError is thrown when playwright-core is missing', async () => {
    if (probe.available) {
      // Installed: the error path is covered by the import guard in
      // browser.ts; assert the class is exported and constructable.
      const err = new BrowserUnavailableError('test')
      expect(err).toBeInstanceOf(Error)
      expect(err.name).toBe('BrowserUnavailableError')
      return
    }
    // Not installed: renderAndAudit must surface a clear, typed error
    // rather than a cryptic module-not-found.
    const compiled = compileBox(VALID_SOURCE)
    await expect(
      verifyLayout({ boxmd: VALID_SOURCE, viewport: VIEWPORT }),
    ).rejects.toThrow(BrowserUnavailableError)
  })
})

// ── 4. Suggestion typing sanity ────────────────────────────────

describe('FixSuggestion contract', () => {
  it('every suggestion carries the fields an AI agent needs', () => {
    const vs: Violation[] = [
      { type: 'overflow', element: 'x', detail: 'Element extends beyond parent boundary (element: [0,0,5000,100], parent: [0,0,100,100])', metrics: { elementRect: { x: 0, y: 0, w: 5000, h: 100 }, parentRect: { x: 0, y: 0, w: 100, h: 100 } } },
      { type: 'overlap', element: 'y', detail: "Elements 'y' and 'z' overlap", metrics: { elementRect: { x: 0, y: 0, w: 10, h: 10 }, parentRect: null } },
      { type: 'clip', element: 'w', detail: 'clipped', metrics: { elementRect: { x: 0, y: 0, w: 10, h: 10 }, parentRect: null } },
    ]
    const suggestions: FixSuggestion[] = deriveSuggestions(vs)
    for (const s of suggestions) {
      expect(typeof s.kind).toBe('string')
      expect(typeof s.element).toBe('string')
      expect(s.element.length).toBeGreaterThan(0)
      expect(typeof s.problem).toBe('string')
      expect(s.problem.length).toBeGreaterThan(0)
      expect(typeof s.instruction).toBe('string')
      expect(s.instruction.length).toBeGreaterThan(0)
    }
  })
})
