// ============================================================
// BOX SYSTEM — Compiler
// Orchestrates: parse → validate (associativity) → generate CSS.
// This is the single entry point for the engine.
// ============================================================

import { parse } from './parser.js'
import { generateCSS } from './css.js'
import type { BoxDocument, CompiledCSS } from './types.js'

export interface CompileResult {
  readonly document: BoxDocument
  readonly output: CompiledCSS
  readonly valid: boolean
  readonly errors: ReadonlyArray<string>
}

/**
 * Compile box.md source text into HTML + CSS.
 * Runs the full pipeline: tokenize → parse → validate → emit.
 */
export function compileBox(source: string): CompileResult {
  const errors: string[] = []

  // Stage 1: Parse
  let document: BoxDocument
  try {
    document = parse(source)
  } catch (e) {
    return {
      document: { objects: [], morphisms: [], constraints: [], breakpoints: [] },
      output: { html: '', css: '', warnings: [] },
      valid: false,
      errors: [(e as Error).message],
    }
  }

  // Stage 2: Validate morphism associativity
  // Compose(A, Compose(B, C)) ≡ Compose(Compose(A, B), C)
  const assocErrors = validateAssociativity(document)
  errors.push(...assocErrors)

  // Stage 3: Generate CSS
  const output = generateCSS(document)

  // Only assocErrors are true failures; CSS warnings are informational
  return {
    document,
    output,
    valid: assocErrors.length === 0,
    errors: [...assocErrors, ...output.warnings],
  }
}

/**
 * Validates that morphism composition is associative.
 * For flow morphisms: A->B->C must produce the same spatial result
 * regardless of grouping. This is the categorical invariant.
 */
function validateAssociativity(doc: BoxDocument): ReadonlyArray<string> {
  const errors: string[] = []
  const flowChains = buildFlowChains(doc.morphisms)

  for (const chain of flowChains) {
    // Any group with mixed directions is an invalid layout — ambiguous grid flow
    const directions = new Set(chain.map(m => (m.type === 'flow' ? m.direction : null)))
    if (directions.size > 1) {
      errors.push(
        'Error: Mixed flow directions in chain — ' +
        'composition requires uniform direction per parent.'
      )
    }
  }

  return errors
}

function buildFlowChains(
  morphisms: ReadonlyArray<{ subject: string; morphism: { type: string; direction?: string } }>,
): Array<Array<{ type: string; direction?: string }>> {
  // Group flows by their subject (parent). Each parent's children form one chain.
  const byParent = new Map<string, Array<{ type: string; direction?: string }>>()
  for (const m of morphisms) {
    if (m.morphism.type !== 'flow') continue
    const group = byParent.get(m.subject) ?? []
    group.push(m.morphism)
    byParent.set(m.subject, group)
  }
  return [...byParent.values()]
}
