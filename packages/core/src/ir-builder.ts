// ============================================================
// BOX SYSTEM — IR Builder
// Converts a parsed BoxDocument AST into the platform-agnostic
// LayoutIR tree. This is the bridge between syntax and output.
//
// Breakpoints: each breakpoint produces a FULL alternate tree.
// Merge rule is additive with last-writer-wins on parent
// assignment — breakpoint morphisms are processed after the base
// set, so re-stating a child under a new parent moves it, and
// anything not restated is retained. This is what makes
// structural reparenting (e.g. sidebar |-> top on mobile)
// expressible without explicit delete syntax.
// ============================================================

import type { BoxDocument, BoxObject, Relation, Length, Spacing } from './types.js'
import type {
  LayoutIR,
  LayoutNode,
  NodeSizing,
  NodeSpacing,
  NodeLayout,
  NodeConstraint,
  SizedValue,
  Spacing4,
  BreakpointVariant,
} from './ir.js'

/**
 * Transforms a BoxDocument (AST) into a LayoutIR (tree + breakpoint variants).
 */
export function buildIR(doc: BoxDocument): LayoutIR {
  const constraintMap = buildConstraintMap(doc.constraints)
  const root = buildRoot(doc.objects, doc.morphisms, constraintMap)

  // Each breakpoint builds its own full tree from merged objects + morphisms.
  const breakpoints: BreakpointVariant[] = doc.breakpoints.map(bp => {
    const objects = applyBoxOverrides(doc.objects, bp.boxOverrides)
    const morphisms = mergeMorphisms(doc.morphisms, bp.morphisms)
    // Breakpoints are max-width boundaries, ordered narrow -> wide.
    return {
      name: bp.name,
      minWidth: bp.width,
      root: buildRoot(objects, morphisms, constraintMap),
    }
  })

  return { root, breakpoints }
}

// ── Tree construction (shared by base + breakpoints) ────────

function buildRoot(
  objects: ReadonlyArray<BoxObject>,
  morphisms: ReadonlyArray<Relation>,
  constraintMap: Map<string, NodeConstraint[]>,
): LayoutNode {
  // Pass 1: assign parentage + per-node layout. Last-writer-wins on
  // the child→parent link so breakpoints can reparent by restating.
  const childParent = new Map<string, string>()   // childId -> parentId
  const layouts = new Map<string, NodeLayout>()
  const childIds = new Set<string>()

  for (const rel of morphisms) {
    childIds.add(rel.object)
    childParent.set(rel.object, rel.subject)

    const childLayout = rel.morphism.type === 'flow'
      ? { placement: 'flow' as const }
      : morphismToLayout(rel)
    layouts.set(rel.object, childLayout)

    // Direction + gap live on the PARENT and describe how it arranges
    // its flow children. Later morphisms overwrite earlier ones.
    if (rel.morphism.type === 'flow') {
      const dir = rel.morphism.direction === 'right' || rel.morphism.direction === 'left' ? 'row' : 'column'
      layouts.set(rel.subject, {
        placement: 'flow',
        direction: dir,
        gap: rel.morphism.gap,
      })
    }
  }

  // Pass 2: derive children lists from the final parent map.
  const children = new Map<string, string[]>()
  for (const [childId, parentId] of childParent) {
    const list = children.get(parentId) ?? []
    list.push(childId)
    children.set(parentId, list)
  }

  // Pass 3: roots are objects that are never children.
  const roots = objects.filter(o => !childIds.has(o.id))

  const built = new Set<string>()
  const rootNodes = roots.map(o => buildNode(o, objects, children, layouts, constraintMap, built))

  return rootNodes.length === 1
    ? rootNodes[0]!
    : createImplicitRoot(rootNodes)
}

function buildNode(
  obj: BoxObject,
  objects: ReadonlyArray<BoxObject>,
  children: Map<string, string[]>,
  layouts: Map<string, NodeLayout>,
  constraintMap: Map<string, NodeConstraint[]>,
  built: Set<string>,
): LayoutNode {
  if (built.has(obj.id)) {
    return createLeaf(obj, layouts.get(obj.id) ?? { placement: 'root' }, constraintMap.get(obj.id) ?? [])
  }
  built.add(obj.id)

  const childIds = children.get(obj.id) ?? []
  const childObjects = childIds
    .map(id => objects.find(o => o.id === id))
    .filter((o): o is BoxObject => o !== undefined)

  return {
    id: obj.id,
    role: obj.role,
    sizing: {
      width: lengthToSized(obj.width),
      height: lengthToSized(obj.height),
    },
    spacing: {
      padding: spacingTo4(obj.padding),
      margin: spacingTo4(obj.margin),
    },
    layout: layouts.get(obj.id) ?? { placement: 'root' },
    constraints: constraintMap.get(obj.id) ?? [],
    children: childObjects.map(c => buildNode(c, objects, children, layouts, constraintMap, built)),
  }
}

function createLeaf(obj: BoxObject, layout: NodeLayout, constraints: NodeConstraint[]): LayoutNode {
  return {
    id: obj.id,
    role: obj.role,
    sizing: { width: lengthToSized(obj.width), height: lengthToSized(obj.height) },
    spacing: { padding: spacingTo4(obj.padding), margin: spacingTo4(obj.margin) },
    layout,
    constraints,
    children: [],
  }
}

function createImplicitRoot(children: LayoutNode[]): LayoutNode {
  return {
    id: '__root__',
    role: 'container',
    sizing: { width: { kind: 'fluid', mode: 'auto' }, height: { kind: 'fluid', mode: 'auto' } },
    spacing: { padding: zeroSpacing(), margin: zeroSpacing() },
    layout: { placement: 'root' },
    constraints: [],
    children,
  }
}

// ── Breakpoint merging ───────────────────────────────────────

/**
 * Merge base + breakpoint morphisms. The two arrays are simply
 * concatenated (base first); buildRoot's last-writer-wins parent
 * assignment handles reparenting and overrides.
 */
function mergeMorphisms(
  base: ReadonlyArray<Relation>,
  override: ReadonlyArray<Relation>,
): Relation[] {
  return [...base, ...override]
}

/**
 * Apply breakpoint box overrides (sizing/spacing) over the base objects.
 */
function applyBoxOverrides(
  objects: ReadonlyArray<BoxObject>,
  overrides: ReadonlyArray<BoxObject>,
): BoxObject[] {
  const byId = new Map<string, BoxObject>()
  for (const o of objects) byId.set(o.id, o)
  for (const o of overrides) {
    const base = byId.get(o.id)
    if (base) {
      byId.set(o.id, {
        ...base,
        width: o.width,
        height: o.height,
        padding: o.padding,
        margin: o.margin,
      })
    } else {
      byId.set(o.id, o)
    }
  }
  return [...byId.values()]
}

function buildConstraintMap(constraints: ReadonlyArray<{ boxId: string; predicate: unknown }>): Map<string, NodeConstraint[]> {
  const map = new Map<string, NodeConstraint[]>()
  for (const c of constraints) {
    const list = map.get(c.boxId) ?? []
    list.push(predicateToConstraint(c.predicate as { kind: string; violation?: string; containerId?: string; min?: number; max?: number }))
    map.set(c.boxId, list)
  }
  return map
}

// ── Conversions ──────────────────────────────────────────────

function morphismToLayout(rel: Relation): NodeLayout {
  const m = rel.morphism
  switch (m.type) {
    case 'flow': {
      const dir = m.direction === 'right' || m.direction === 'left' ? 'row' : 'column'
      return { placement: 'flow', direction: dir, gap: m.gap }
    }
    case 'align':
      return { placement: 'align', align: m.target }
    case 'attach':
      return { placement: 'attach', edge: m.edge }
  }
}

function lengthToSized(l: Length): SizedValue {
  if (l.kind === 'auto') return { kind: 'fluid', mode: 'auto' }
  if (l.kind === 'fr') return { kind: 'fluid', mode: 'fr', value: l.value }
  if (l.kind === 'percent') return { kind: 'fluid', mode: 'percent', value: l.value }
  if (l.kind === 'vw') return { kind: 'fluid', mode: 'vw', value: l.value }
  if (l.kind === 'vh') return { kind: 'fluid', mode: 'vh', value: l.value }
  return { kind: 'fixed', value: l.value, unit: 'px' }
}

function spacingTo4(s: Spacing): Spacing4 {
  switch (s.kind) {
    case 'all': return { top: s.value, right: s.value, bottom: s.value, left: s.value }
    case 'axis': return { top: s.vertical, right: s.horizontal, bottom: s.vertical, left: s.horizontal }
    case 'sides': return { top: s.top, right: s.right, bottom: s.bottom, left: s.left }
  }
}

function zeroSpacing(): Spacing4 {
  return { top: 0, right: 0, bottom: 0, left: 0 }
}

function predicateToConstraint(p: { kind: string; violation?: string; containerId?: string; min?: number; max?: number }): NodeConstraint {
  if (p.kind === 'never') {
    return { type: 'never', violation: p.violation as NodeConstraint['violation'] }
  }
  if (p.kind === 'fits') {
    return { type: 'fits', target: p.containerId }
  }
  return { type: 'range', ...(p.min !== undefined ? { min: p.min } : {}), ...(p.max !== undefined ? { max: p.max } : {}) } as NodeConstraint
}
