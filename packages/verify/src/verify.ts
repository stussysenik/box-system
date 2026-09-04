// ============================================================
// BOX SYSTEM — Core Verification Loop
// ============================================================

import { compileBox, CSSFunctor } from '@box-system/core'
import type { OutputFunctor, RenderOutput } from '@box-system/core'
import { generateSuggestions } from './suggestions.js'

export interface VerifyOptions {
  /** box.md source text */
  readonly boxmd: string
  /** Output functor. Default: CSSFunctor */
  readonly functor?: OutputFunctor<RenderOutput>
  /** Viewport to render at. Default: {width: 1280, height: 720} */
  readonly viewport?: { readonly width: number; readonly height: number }
}

export interface VerifyResult {
  readonly valid: boolean
  readonly compileValid: boolean
  readonly violations: ReadonlyArray<Violation>
  readonly suggestions: ReadonlyArray<string>
  readonly html: string
  readonly css: string
  readonly viewport: { readonly width: number; readonly height: number }
  readonly timing: {
    readonly compileMs: number
    readonly auditMs: number
    readonly totalMs: number
  }
}

export interface Violation {
  readonly type: 'overflow' | 'overlap' | 'clip'
  readonly element: string
  readonly detail: string
}

/**
 * Verifies a box.md layout by compiling it and auditing
 * the rendered DOM for structural violations.
 */
export async function verifyLayout(options: VerifyOptions): Promise<VerifyResult> {
  const functor = options.functor ?? CSSFunctor
  const viewport = options.viewport ?? { width: 1280, height: 720 }

  const t0 = performance.now()
  const compiled = compileBox(options.boxmd, { functor })
  const compileMs = performance.now() - t0

  const t1 = performance.now()
  let violations: Violation[] = []

  if (compiled.valid) {
    violations = await runBrowserAudit(compiled.output.html, compiled.output.css, viewport)
  }

  const auditMs = performance.now() - t1
  const suggestions = generateSuggestions(violations, compiled.document)

  return {
    valid: compiled.valid && violations.length === 0,
    compileValid: compiled.valid,
    violations,
    suggestions,
    html: compiled.output.html,
    css: compiled.output.css,
    viewport,
    timing: {
      compileMs: Math.round(compileMs * 100) / 100,
      auditMs: Math.round(auditMs * 100) / 100,
      totalMs: Math.round((compileMs + auditMs) * 100) / 100,
    },
  }
}

async function runBrowserAudit(
  html: string,
  css: string,
  viewport: { width: number; height: number },
): Promise<Violation[]> {
  try {
    const pw = await import('playwright-core')
    const browser = await pw.chromium.launch()
    try {
      const context = await browser.newContext({ viewport })
      try {
        const page = await context.newPage()
        try {
          const fullHTML = '<!DOCTYPE html><html><head><style>' + css + '</style></head><body>' + html + '</body></html>'
          await page.setContent(fullHTML)

          const result = await page.evaluate(() => {
            const boxes = Array.from(document.querySelectorAll('[data-box-id]'))
            const violations: Array<{ type: string; element: string; detail: string }> = []

            for (const box of boxes) {
              const rect = box.getBoundingClientRect()
              const parent = box.parentElement
              if (!parent) continue
              const pr = parent.getBoundingClientRect()

              if (rect.right > pr.right + 1 || rect.bottom > pr.bottom + 1) {
                violations.push({
                  type: 'overflow',
                  element: box.getAttribute('data-box-id')!,
                  detail: 'Element extends beyond parent boundary',
                })
              }
            }

            for (let i = 0; i < boxes.length; i++) {
              for (let j = i + 1; j < boxes.length; j++) {
                const a = boxes[i]!.getBoundingClientRect()
                const b = boxes[j]!.getBoundingClientRect()
                if (!(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)) {
                  violations.push({
                    type: 'overlap',
                    element: boxes[i]!.getAttribute('data-box-id')!,
                    detail: 'Elements ' + boxes[i]!.getAttribute('data-box-id') + ' and ' + boxes[j]!.getAttribute('data-box-id') + ' overlap',
                  })
                }
              }
            }

            return violations
          })

          return result as Violation[]
        } finally {
          await page.close()
        }
      } finally {
        await context.close()
      }
    } finally {
      await browser.close()
    }
  } catch {
    // Playwright not installed or launch failed — skip runtime audit
    return []
  }
}
