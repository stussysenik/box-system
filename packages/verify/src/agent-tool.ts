// ============================================================
// BOX SYSTEM — LLM Agent Tool Definition
// Exposes verify_layout as a function-calling tool an AI agent
// can invoke in a self-correction loop:
//
//   agent generates box.md -> tool verifies -> violations returned
//   -> agent edits box.md -> tool verifies again -> ... -> valid
//
// The tool definition follows the common "OpenAI-style" shape
// (name + description + JSON Schema input) plus an execute
// handler, so it plugs into most function-calling runtimes.
// ============================================================

import { verifyLayout } from './verify.js'
import { DEFAULT_VIEWPORT } from './types.js'
import type { OutputFunctor, RenderOutput } from '@box-system/core'
import type { Viewport } from './types.js'

/** JSON Schema for the tool's single input, `boxmd`. */
const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    boxmd: {
      type: 'string',
      description: 'The box.md layout source to verify.',
    },
  },
  required: ['boxmd'],
} as const

/** The serialized report returned to the agent after a verification. */
export interface AgentToolResult {
  valid: boolean
  violations: Array<{
    type: 'overflow' | 'overlap' | 'clip'
    element: string
    detail: string
  }>
  suggestions: Array<{
    kind: string
    element: string
    problem: string
    instruction: string
  }>
  elements: Array<{
    id: string
    rect: [number, number, number, number]
  }>
}

export interface AgentToolOptions {
  /** Optional functor override forwarded to the compiler. */
  readonly functor?: OutputFunctor<RenderOutput>
  /** Optional viewport override (defaults to 1280x800). */
  readonly viewport?: Viewport
}

export interface AgentTool {
  readonly name: 'verify_layout'
  readonly description: string
  readonly inputSchema: typeof INPUT_SCHEMA
  /** Execute the tool against a box.md string. */
  readonly execute: (input: { boxmd: string }) => Promise<AgentToolResult>
}

/**
 * Creates the `verify_layout` tool for an LLM function-calling loop.
 *
 * The returned object carries both the static tool definition
 * (name/description/schema) an LLM uses to decide to call it, and
 * an `execute` handler the runtime calls with the model-produced
 * arguments. The handler returns a compact, serializable report
 * describing any violations and how to fix them — exactly the
 * feedback an agent needs to self-correct the layout.
 */
export function createAgentTool(options: AgentToolOptions = {}): AgentTool {
  return {
    name: 'verify_layout',
    description:
      'Verify a box.md layout renders without overflow or overlap. ' +
      'Compiles the source, renders it in a headless browser, and audits ' +
      'the live DOM geometry. Returns any violations found and concrete ' +
      'fix instructions the caller can apply to the box.md source.',
    inputSchema: INPUT_SCHEMA,

    async execute(input: { boxmd: string }): Promise<AgentToolResult> {
      const boxmd = input.boxmd
      const result = await verifyLayout({
        boxmd,
        functor: options.functor,
        viewport: options.viewport ?? DEFAULT_VIEWPORT,
      })

      return {
        valid: result.valid,
        violations: result.violations.map((v) => ({
          type: v.type,
          element: v.element,
          detail: v.detail,
        })),
        suggestions: result.suggestions.map((s) => ({
          kind: s.kind,
          element: s.element,
          problem: s.problem,
          instruction: s.instruction,
        })),
        elements: result.report.elements.map((e) => ({
          id: e.id,
          rect: [
            e.boundingRect.x,
            e.boundingRect.y,
            e.boundingRect.width,
            e.boundingRect.height,
          ] as [number, number, number, number],
        })),
      }
    },
  }
}
