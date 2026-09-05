// ============================================================
// BOX SYSTEM — Node → CSS property map
// Shared helper: turns a LayoutNode's box model + layout into a
// flat Record<css-property, value>. Consumed by the CSS functor
// (base rules) and by all functors (breakpoint @media diffs).
// ============================================================

import type { LayoutNode, SizedValue } from './ir.js'

/** The CSS declarations a single node contributes, as a flat map. */
export type CSSProps = Record<string, string>

/**
 * Compute the CSS property map for a node. This is the single
 * source of truth for "what styles does this box produce" — the
 * CSS functor renders it directly; breakpoint diffs compare two
 * such maps to find what changed at a given viewport.
 */
export function nodeStyle(node: LayoutNode): CSSProps {
  const props: CSSProps = {}

  // Sizing
  const w = sizingValue(node.sizing.width)
  if (w !== 'auto') props.width = w
  const h = sizingValue(node.sizing.height)
  if (h !== 'auto') props.height = h

  // Spacing
  const p = node.spacing.padding
  if (p.top || p.right || p.bottom || p.left) {
    props.padding = `${p.top}px ${p.right}px ${p.bottom}px ${p.left}px`
  }
  const m = node.spacing.margin
  if (m.top || m.right || m.bottom || m.left) {
    props.margin = `${m.top}px ${m.right}px ${m.bottom}px ${m.left}px`
  }

  // Layout (only nodes with children establish a grid)
  if (node.children.length > 0) {
    props.display = 'grid'
    props['box-sizing'] = 'border-box'

    const flowDir = node.layout.direction
      ?? node.children.find(c => c.layout.direction)?.layout.direction
    if (flowDir) {
      props['grid-auto-flow'] = flowDir
      const trackProp = flowDir === 'row' ? 'grid-auto-columns' : 'grid-auto-rows'
      const tracks = node.children.map(c =>
        sizingValue(flowDir === 'row' ? c.sizing.width : c.sizing.height),
      )
      props[trackProp] = tracks.join(' ')
    }
    if (node.layout.gap && node.layout.gap > 0) {
      props.gap = `${node.layout.gap}px`
    }
  } else {
    props['box-sizing'] = 'border-box'
  }

  // Attach edges resolve to concrete sizing/positioning.
  if (node.layout.placement === 'attach' && node.layout.edge) {
    applyAttach(node.layout.edge, props)
  }

  return props
}

/** Apply an attach edge by mutating the props map in place. */
function applyAttach(edge: string, props: CSSProps): void {
  switch (edge) {
    case 'fill':
      props.width = '100%'
      props.height = '100%'
      break
    case 'fill-top':
      props.width = '100%'
      props.position = 'sticky'
      props.top = '0'
      break
    case 'fill-bottom':
      props.width = '100%'
      props.position = 'sticky'
      props.bottom = '0'
      break
    case 'fill-left':
      props.height = '100%'
      props.position = 'sticky'
      props.left = '0'
      break
    case 'fill-right':
      props.height = '100%'
      props.position = 'sticky'
      props.right = '0'
      break
    case 'top':
      props.position = 'sticky'
      props.top = '0'
      break
    case 'bottom':
      props.position = 'sticky'
      props.bottom = '0'
      break
    case 'left':
      props.position = 'sticky'
      props.left = '0'
      break
    case 'right':
      props.position = 'sticky'
      props.right = '0'
      break
  }
}

function sizingValue(s: SizedValue): string {
  if (s.kind === 'fluid') {
    if (s.mode === 'auto') return 'auto'
    if (s.mode === 'fr') return `${s.value}fr`
    if (s.mode === 'percent') return `${s.value}%`
    if (s.mode === 'vw') return `${s.value}vw`
    if (s.mode === 'vh') return `${s.value}vh`
    return 'auto'
  }
  return `${s.value}px`
}

// ── Breakpoint diffing ───────────────────────────────────────

/**
 * Flatten a tree into a map keyed by node id.
 */
export function flatten(tree: LayoutNode): Map<string, LayoutNode> {
  const out = new Map<string, LayoutNode>()
  const walk = (n: LayoutNode) => {
    out.set(n.id, n)
    n.children.forEach(walk)
  }
  walk(tree)
  return out
}

/**
 * Diff base vs breakpoint: return, per node id, only the CSS
 * properties that changed. This drives the @media override block
 * for every output functor.
 */
export function diffBreakpoint(base: LayoutNode, bp: LayoutNode): Map<string, CSSProps> {
  const baseNodes = flatten(base)
  const bpNodes = flatten(bp)
  const changed = new Map<string, CSSProps>()

  for (const [id, bpNode] of bpNodes) {
    const baseNode = baseNodes.get(id)
    const baseProps = baseNode ? nodeStyle(baseNode) : {}
    const bpProps = nodeStyle(bpNode)

    const diff: CSSProps = {}
    const allKeys = new Set([...Object.keys(baseProps), ...Object.keys(bpProps)])
    for (const key of allKeys) {
      if (baseProps[key] !== bpProps[key]) {
        diff[key] = bpProps[key] ?? ''
      }
    }
    if (Object.keys(diff).length > 0) {
      changed.set(id, diff)
    }
  }
  return changed
}

/** Render a CSSProps map into a declaration block (no selector). */
export function renderProps(props: CSSProps): string {
  return Object.entries(props)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n')
}
