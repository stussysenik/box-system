// ============================================================
// BOX SYSTEM — Verify Package Types
// Shared contracts for the headless verification loop.
// ============================================================

import type { OutputFunctor, RenderOutput } from '@box-system/core'
import type { TelemetryReport, Violation } from '@box-system/telemetry'

export type { TelemetryReport, Violation }

/** A single fix instruction derived from a layout violation. */
export interface FixSuggestion {
  /** The violation kind this addresses. */
  readonly kind: Violation['type']
  /** The element id the suggestion targets. */
  readonly element: string
  /** Human-readable explanation of what is wrong. */
  readonly problem: string
  /** Concrete instruction an AI agent can act on to fix it. */
  readonly instruction: string
}

/** Viewport dimensions for the headless render. */
export interface Viewport {
  readonly width: number
  readonly height: number
}

/** Options for verifyLayout. */
export interface VerifyOptions {
  /** Raw box.md source text. */
  readonly boxmd: string
  /** Optional functor override (defaults to vanilla CSS). */
  readonly functor?: OutputFunctor<RenderOutput>
  /** Optional viewport override (defaults to 1280x800). */
  readonly viewport?: Viewport
}

/** Result of a verification run. */
export interface VerifyResult {
  /** True only if the layout compiled AND rendered with no violations. */
  readonly valid: boolean
  /** The raw telemetry report from the rendered DOM. */
  readonly report: TelemetryReport
  /** Structured violations (alias of report.violations). */
  readonly violations: ReadonlyArray<Violation>
  /** Human-readable fix instructions derived from violations. */
  readonly suggestions: ReadonlyArray<FixSuggestion>
  /** The compiled HTML that was rendered. */
  readonly html: string
  /** The compiled CSS that was rendered. */
  readonly css: string
  /** Compile-stage errors, if the source failed to compile. */
  readonly compileErrors: ReadonlyArray<string>
}

export const DEFAULT_VIEWPORT: Viewport = { width: 1280, height: 800 }
