// ============================================================
// BOX SYSTEM — Core Type Definitions
// The categorical data model: Objects, Morphisms, and Documents.
// Zero dependencies. Pure structural types.
// ============================================================

// ── Objects ──────────────────────────────────────────────────

/** A spatial object — the fundamental unit of layout. */
export interface BoxObject {
  readonly id: string
  readonly width: Length
  readonly height: Length
  readonly padding: Spacing
  readonly margin: Spacing
  readonly role: Role
}

export type Role = 'container' | 'leaf' | 'text' | 'image' | 'overlay'

export type Length =
  | { readonly kind: 'px'; readonly value: number }
  | { readonly kind: 'percent'; readonly value: number }
  | { readonly kind: 'vw'; readonly value: number }
  | { readonly kind: 'vh'; readonly value: number }
  | { readonly kind: 'em'; readonly value: number }
  | { readonly kind: 'fr'; readonly value: number }
  | { readonly kind: 'auto' }

export type Spacing =
  | { readonly kind: 'all'; readonly value: number }
  | { readonly kind: 'axis'; readonly vertical: number; readonly horizontal: number }
  | { readonly kind: 'sides'; readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }

// ── Morphisms (Relations) ───────────────────────────────────

/**
 * A morphism is a structural relationship between two objects.
 * Composition of morphisms MUST be associative — this is the
 * invariant that guarantees layout correctness regardless of
 * nesting depth.
 */
export type Morphism =
  | FlowMorphism
  | AlignMorphism
  | AttachMorphism

export interface FlowMorphism {
  readonly type: 'flow'
  readonly direction: Direction
  readonly gap: number
  readonly wrap: boolean
}

export type Direction = 'right' | 'down' | 'left' | 'up'

export interface AlignMorphism {
  readonly type: 'align'
  readonly target: AlignTarget
}

export type AlignTarget =
  | 'center' | 'top' | 'bottom' | 'left' | 'right'
  | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

export interface AttachMorphism {
  readonly type: 'attach'
  readonly edge: Edge
}

export type Edge = 'top' | 'bottom' | 'left' | 'right' | 'fill' | 'fill-top' | 'fill-bottom' | 'fill-left' | 'fill-right'

// ── Constraints (Invariants) ────────────────────────────────

/**
 * A constraint is a mathematical assertion that must hold
 * across the specified viewport range. These become the
 * verification predicates checked by the telemetry auditor
 * and (eventually) the Lean 4 proof kernel.
 */
export interface Constraint {
  readonly boxId: string
  readonly predicate: Predicate
}

export type Predicate =
  | { readonly kind: 'range'; readonly min: number; readonly max: number }
  | { readonly kind: 'fits'; readonly containerId: string }
  | { readonly kind: 'never'; readonly violation: Violation }

export type Violation = 'overlap' | 'overflow' | 'clip'

// ── Viewport Bounds ─────────────────────────────────────────

export interface ViewportRange {
  readonly min: number
  readonly max: number
}

// ── Document ────────────────────────────────────────────────

/**
 * A complete box.md document: objects, morphisms between them,
 * and the invariants that must hold.
 */
export interface BoxDocument {
  readonly objects: ReadonlyArray<BoxObject>
  readonly morphisms: ReadonlyArray<Relation>
  readonly constraints: ReadonlyArray<Constraint>
  readonly breakpoints: ReadonlyArray<Breakpoint>
}

/** A relation connects a subject object to an object via a morphism. */
export interface Relation {
  readonly subject: string
  readonly morphism: Morphism
  readonly object: string
}

export interface Breakpoint {
  readonly name: string
  readonly width: number
  readonly morphisms: ReadonlyArray<Relation>
  /** Box overrides inside a breakpoint redefine sizing/spacing for that viewport. */
  readonly boxOverrides: ReadonlyArray<BoxObject>
}

// ── Compiled Output ─────────────────────────────────────────

/** The CSS output of the compiler. */
export interface CompiledCSS {
  readonly html: string
  readonly css: string
  readonly warnings: ReadonlyArray<string>
}
