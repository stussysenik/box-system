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
  const assocErrors = validateAssociativity(document)
  errors.push(...assocErrors)

  // Stage 3b: Detect orphan objects (no relations at all)
  const orphanWarnings = detectOrphans(document, ir)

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
    errors: [...errors, ...orphanWarnings, ...rendered.metadata.warnings],
  }
}

/**
 * Detects objects that have no relations (neither subject nor
 * object in any morphism). These won't participate in layout.
 */
function detectOrphans(doc: BoxDocument, ir: LayoutIR): ReadonlyArray<string> {
  const connected = new Set<string>()
  for (const r of doc.morphisms) {
    connected.add(r.subject)
    connected.add(r.object)
  }

  const orphans: string[] = []
  for (const obj of doc.objects) {
    if (!connected.has(obj.id)) {
      orphans.push("Box '" + obj.id + "' has no relations — it will render but may not participate in layout.")
    }
  }
  return orphans
}

/**
 * Validates that morphism composition is associative within
 * each parent's flow group. All children of a given parent
 * must flow in the same direction — otherwise the layout
 * grid is ambiguous and composition is non-associative.
 *
 * Checks the document's flow morphisms directly: groups them
 * by subject (parent) and ensures each parent's children all
 * flow in the same direction.
 */
function validateAssociativity(doc: BoxDocument): ReadonlyArray<string> {
  const errors: string[] = []

  // Group flow morphisms by subject
  const flowsByParent = new Map<string, Set<'row' | 'column'>>()
  for (const rel of doc.morphisms) {
    if (rel.morphism.type !== 'flow') continue
    const dir: 'row' | 'column' =
      rel.morphism.direction === 'right' || rel.morphism.direction === 'left' ? 'row' : 'column'
    const set = flowsByParent.get(rel.subject) ?? new Set()
    set.add(dir)
    flowsByParent.set(rel.subject, set)
  }

  // Any parent with >1 direction = mixed = non-associative
  for (const [parentId, directions] of flowsByParent) {
    if (directions.size > 1) {
      errors.push(
        'Error: Mixed flow directions under "' + parentId + '" — ' +
        'categorical composition requires uniform direction per parent.'
      )
    }
  }

  return errors
}
