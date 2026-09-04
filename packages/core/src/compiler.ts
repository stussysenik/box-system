// ============================================================
// BOX SYSTEM — Compiler
// Orchestrates: parse → build IR → validate → functor render.
// The compiler is functor-agnostic. Swap functors to target
// different CSS libraries without changing the pipeline.
// ============================================================

import { parse } from './parser.js'
import { buildIR } from './ir-builder.js'
import { CSSFunctor } from './functor-css.js'
import type { BoxDocument, CompiledCSS } from './types.js'
import type { OutputFunctor, RenderOutput, LayoutIR } from './ir.js'

export interface CompileResult {
  readonly document: BoxDocument
  readonly ir: LayoutIR
  readonly output: CompiledCSS
  readonly valid: boolean
  readonly errors: ReadonlyArray<string>
}

export interface CompileOptions {
  /** Which output functor to use. Default: vanilla CSS. */
  readonly functor?: OutputFunctor<RenderOutput>
}

/**
 * Compile box.md source text into HTML + CSS.
 * Pipeline: tokenize → parse → IR → validate → render.
 */
export function compileBox(source: string, options: CompileOptions = {}): CompileResult {
  const functor = options.functor ?? CSSFunctor
  const errors: string[] = []

  // Stage 1: Parse
  let document: BoxDocument
  try {
    document = parse(source)
  } catch (e) {
    return {
      document: { objects: [], morphisms: [], constraints: [], breakpoints: [] },
      ir: { root: { id: '__empty__', role: 'container', sizing: { width: { kind: 'fluid', mode: 'auto' }, height: { kind: 'fluid', mode: 'auto' } }, spacing: { padding: { top: 0, right: 0, bottom: 0, left: 0 }, margin: { top: 0, right: 0, bottom: 0, left: 0 } }, layout: { placement: 'root' }, constraints: [], children: [] }, breakpoints: [] },
      output: { html: '', css: '', warnings: [] },
      valid: false,
      errors: [(e as Error).message],
    }
  }

  // Stage 2: Build intermediate representation
  const ir = buildIR(document)

  // Stage 3: Validate morphism associativity
  const assocErrors = validateAssociativity(ir)
  errors.push(...assocErrors)

  // Stage 4: Render via functor
  const rendered = functor.render(ir)

  return {
    document,
    ir,
    output: {
      html: rendered.html,
      css: rendered.stylesheet,
      warnings: rendered.metadata.warnings,
    },
    valid: assocErrors.length === 0,
    errors: [...errors, ...rendered.metadata.warnings],
  }
}

/**
 * Validates that morphism composition is associative within
 * each parent's flow group. All children of a given parent
 * must flow in the same direction — otherwise the layout
 * grid is ambiguous and composition is non-associative.
 */
function validateAssociativity(ir: LayoutIR): ReadonlyArray<string> {
  const errors: string[] = []

  const checkNode = (node: LayoutIR['root']) => {
    if (node.children.length < 2) return

    const directions = new Set<string>()
    for (const child of node.children) {
      if (child.layout.placement === 'flow' && child.layout.direction) {
        directions.add(child.layout.direction)
      }
    }

    if (directions.size > 1) {
      errors.push(
        'Error: Mixed flow directions under "' + node.id + '" — ' +
        'categorical composition requires uniform direction per parent.'
      )
    }

    for (const child of node.children) checkNode(child)
  }

  checkNode(ir.root)
  return errors
}
