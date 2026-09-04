// ============================================================
// BOX SYSTEM — IR Builder
// Converts a parsed BoxDocument AST into the platform-agnostic
// LayoutIR tree. This is the bridge between syntax and output.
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
} from './ir.js'

/**
 * Transforms a BoxDocument (AST) into a LayoutIR (tree).
 * Walks the relation graph to build parent-child hierarchy.
 */
export function buildIR(doc: BoxDocument): LayoutIR {
  const children = new Map<string, string[]>()  // parentId -> childIds
  const layouts = new Map<string, NodeLayout>()
  const childIds = new Set<string>()

  // First pass: process relations to build hierarchy + layout info
  for (const rel of doc.morphisms) {
    const childId = rel.object
    childIds.add(childId)

    // Register parent-child relationship
    const siblings = children.get(rel.subject) ?? []
    siblings.push(childId)
    children.set(rel.subject, siblings)

    // The child's layout: how it participates in the parent's flow.
    // For flow children, this is just 'flow' (direction lives on parent).
    // For align/attach, the target/edge fully describes placement.
    const childLayout = rel.morphism.type === 'flow'
      ? { placement: 'flow' as const }
      : morphismToLayout(rel)
    layouts.set(childId, childLayout)

    // Direction + gap are properties of the PARENT's layout.
    // They define how the parent arranges its flow children.
    if (rel.morphism.type === 'flow') {
      const dir = rel.morphism.direction === 'right' || rel.morphism.direction === 'left' ? 'row' : 'column'
      const existing = layouts.get(rel.subject)
      const existingGap = existing?.gap ?? 0
      layouts.set(rel.subject, {
        placement: 'flow' as const,
        direction: dir,
        gap: Math.max(existingGap, rel.morphism.gap),
      })
    }
  }

  // Second pass: find roots (objects that are never children)
  const roots = doc.objects.filter(o => !childIds.has(o.id))

  // Third pass: build the tree recursively
  const built = new Set<string>()
  const rootNodes = roots.map(o => buildNode(o, doc, children, layouts, built))

  // Constraints attach to their target nodes
  const constraintMap = new Map<string, NodeConstraint[]>()
  for (const c of doc.constraints) {
    const list = constraintMap.get(c.boxId) ?? []
    list.push(predicateToConstraint(c.predicate))
    constraintMap.set(c.boxId, list)
  }

  // Merge constraints into nodes
  const attachConstraints = (node: LayoutNode): LayoutNode => {
    const cs = constraintMap.get(node.id) ?? []
    return {
      ...node,
      constraints: cs,
      children: node.children.map(attachConstraints),
    }
  }

  const rootWithConstraints = rootNodes.map(attachConstraints)

  // For now, use the first root as the IR root
  // (multi-root layouts wrap in an implicit container)
  const root = rootWithConstraints.length === 1
    ? rootWithConstraints[0]!
    : createImplicitRoot(rootWithConstraints)

  return {
    root,
    breakpoints: [],  // TODO: build breakpoint variants
  }
}

function buildNode(
  obj: BoxObject,
  doc: BoxDocument,
  children: Map<string, string[]>,
  layouts: Map<string, NodeLayout>,
  built: Set<string>,
): LayoutNode {
  if (built.has(obj.id)) {
    // Guard against cycles — return a leaf
    return createLeaf(obj, layouts.get(obj.id) ?? { placement: 'root' })
  }
  built.add(obj.id)

  const childIds = children.get(obj.id) ?? []
  const childObjects = childIds
    .map(id => doc.objects.find(o => o.id === id))
    .filter((o): o is BoxObject => o !== undefined)

  const layout = layouts.get(obj.id) ?? { placement: 'root' }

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
    layout,
    constraints: [],
    children: childObjects.map(c => buildNode(c, doc, children, layouts, built)),
  }
}

function createLeaf(obj: BoxObject, layout: NodeLayout): LayoutNode {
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
    layout,
    constraints: [],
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

function predicateToConstraint(p: { kind: string; violation?: string; containerId?: string }): NodeConstraint {
  if (p.kind === 'never') {
    return { type: 'never', violation: p.violation as NodeConstraint['violation'] }
  }
  if (p.kind === 'fits') {
    return { type: 'fits', target: p.containerId }
  }
  return { type: 'range' }
}
