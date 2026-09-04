// ============================================================
// BOX SYSTEM — Core Verification Loop
// Ties the compiler + telemetry auditor into a single
// headless-browser feedback loop an AI agent can self-correct
// against.
//
// Pipeline: box.md -> compile -> render in headless Chromium
// -> audit DOM telemetry -> derive fix suggestions.
// ============================================================

import { compileBox } from '@box-system/core'
import { deriveSuggestions } from './suggestions.js'
import { renderAndAudit } from './browser.js'
import { filterViolations } from './filter.js'
import type { ElementRect } from './filter.js'
import { DEFAULT_VIEWPORT } from './types.js'
import type { VerifyOptions, VerifyResult } from './types.js'

/**
 * Compiles a box.md source, renders it in a headless browser,
 * audits the rendered DOM for layout violations, and returns a
 * structured report with human-readable fix suggestions.
 *
 * This is the "proof milestone" function: it demonstrates that an
 * AI can generate box.md, compile it, render it, detect layout
 * errors via DOM telemetry, and self-correct from the suggestions.
 *
 * @param options.boxmd     Raw box.md source text (required).
 * @param options.functor   Optional functor override (default: vanilla CSS).
 * @param options.viewport  Optional viewport size (default: 1280x800).
 * @returns A VerifyResult with validity, report, violations, and suggestions.
 *
 * @throws BrowserUnavailableError only if the source compiled but
 *         playwright-core is not installed. A compile failure never
 *         throws — it is reported via result.valid === false.
 */
export async function verifyLayout(options: VerifyOptions): Promise<VerifyResult> {
  const viewport = options.viewport ?? DEFAULT_VIEWPORT

  // Stage 1: Compile box.md -> HTML + CSS.
  const compiled = compileBox(options.boxmd, options.functor ? { functor: options.functor } : {})

  // If the compiler rejected the source, report it without launching
  // a browser — there is nothing renderable to audit.
  if (!compiled.valid) {
    return {
      valid: false,
      report: emptyReport(viewport),
      violations: [],
      suggestions: derivedCompileErrors(compiled.errors),
      html: compiled.output.html,
      css: compiled.output.css,
      compileErrors: compiled.errors,
    }
  }

  // Stage 2: Render in a headless browser and audit live geometry.
  const report = await renderAndAudit(compiled.output.html, compiled.output.css, viewport)

  // Stage 2b: Filter telemetry false positives. The raw auditor flags
  // parent->child containment as "overlap"; the verify layer removes
  // those so the result reflects genuinely actionable problems. The
  // raw `report` is preserved unchanged for debugging.
  const elementRects: ElementRect[] = report.elements.map((e) => ({
    id: e.id,
    x: e.boundingRect.x,
    y: e.boundingRect.y,
    width: e.boundingRect.width,
    height: e.boundingRect.height,
  }))
  const actionableViolations = filterViolations(report.violations, elementRects)

  // Stage 3: Derive actionable fix instructions from violations.
  const suggestions = [
    ...deriveSuggestions(actionableViolations),
    ...derivedCompileErrors(compiled.errors),
  ]

  return {
    valid: actionableViolations.length === 0 && compiled.valid,
    report,
    violations: actionableViolations,
    suggestions,
    html: compiled.output.html,
    css: compiled.output.css,
    compileErrors: compiled.errors,
  }
}

/** A neutral empty report used when compilation fails before render. */
function emptyReport(viewport: { width: number; height: number }) {
  return {
    timestamp: Date.now(),
    viewport,
    elements: [],
    violations: [],
    valid: true,
  }
}

/**
 * Surfaces compile-stage warnings/errors as suggestions so the
 * agent gets a unified list of things to fix regardless of stage.
 */
function derivedCompileErrors(errors: ReadonlyArray<string>) {
  return errors.map((message) => ({
    kind: 'clip' as const,
    element: '__compile__',
    problem: message,
    instruction: 'Fix the box.md syntax/structure error above, then re-verify.',
  }))
}
