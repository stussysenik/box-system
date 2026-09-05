// ============================================================
// BOX SYSTEM — Intermediate Representation (IR)
//
// Platform-agnostic layout tree. This is the single source of
// truth that all output functors consume. Adding a new CSS
// library = writing one new functor. The IR never changes.
// ============================================================

import type { BoxObject, Relation, Constraint, Breakpoint } from './types.js'

/**
 * A node in the layout tree. Each node has:
 *  - identity (id, role)
 *  - box model (sizing, spacing)
 *  - layout placement (how it flows relative to siblings)
 *  - children (nested nodes)
 *
 * No CSS, no Tailwind, no framework-specific data here.
 * Pure geometry + relationships.
 */
export interface LayoutNode {
  readonly id: string
  readonly role: BoxObject['role']
  readonly sizing: NodeSizing
  readonly spacing: NodeSpacing
  readonly layout: NodeLayout
  readonly constraints: ReadonlyArray<NodeConstraint>
  readonly children: ReadonlyArray<LayoutNode>
}

export interface NodeSizing {
  readonly width: SizedValue
  readonly height: SizedValue
}

export interface NodeSpacing {
  readonly padding: Spacing4
  readonly margin: Spacing4
}

/** A spacing value for one side of the box model. */
export interface Spacing4 {
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly left: number
}

/**
 * How this node participates in its parent's layout flow.
 * - 'root': no parent flow (top-level)
 * - 'flow': participates in parent's grid-auto-flow
 * - 'attach': pinned to a parent edge (fill, top, etc.)
 * - 'align': positioned via alignment within parent
 */
export interface NodeLayout {
  readonly placement: 'root' | 'flow' | 'attach' | 'align'
  readonly direction?: 'row' | 'column'  // for flow
  readonly gap?: number                   // for flow
  readonly edge?: string                  // for attach: 'fill', 'fill-top', etc.
  readonly align?: string                 // for align: 'center', 'top-left', etc.
}

export interface NodeConstraint {
  readonly type: 'never' | 'fits' | 'range'
  readonly violation?: 'overlap' | 'overflow' | 'clip'
  readonly target?: string
  readonly min?: number
  readonly max?: number
}

/** A concrete size: fixed (px) or fluid (auto, fr, %). */
export type SizedValue =
  | { readonly kind: 'fixed'; readonly value: number; readonly unit: 'px' }
  | { readonly kind: 'fluid'; readonly mode: 'auto' | 'fr' | 'percent' | 'vw' | 'vh'; readonly value?: number }

/**
 * The complete IR: a tree of layout nodes plus responsive
 * variants. This is what every functor receives.
 */
export interface LayoutIR {
  readonly root: LayoutNode
  readonly breakpoints: ReadonlyArray<BreakpointVariant>
}

export interface BreakpointVariant {
  readonly name: string
  readonly minWidth: number
  readonly root: LayoutNode
}

// ── Functor Interface ────────────────────────────────────────

/**
 * A functor transforms the platform-agnostic IR into a
 * specific output format. One functor per target library.
 *
 * - VanillaCSSFunctor  → plain CSS
 * - TailwindFunctor    → Tailwind utility classes
 * - StyleObjectFunctor → React/CSSProperties objects
 * - BootstrapFunctor   → Bootstrap class names
 * - SCSSFunctor       → SCSS with variables
 */
export interface OutputFunctor<TOutput> {
  readonly name: string
  render(ir: LayoutIR): TOutput
}

/** Standard output bundle from any functor. */
export interface RenderOutput {
  readonly html: string
  readonly stylesheet: string
  readonly metadata: RenderMetadata
}

export interface RenderMetadata {
  readonly functor: string
  readonly nodeCount: number
  readonly maxDepth: number
  readonly warnings: ReadonlyArray<string>
}
