// ============================================================
// BOX SYSTEM — Tachyons Functor
// Emits Tachyons utility-class strings for the base layout,
// plus a plain CSS stylesheet for the values that fall outside
// Tachyons' fixed scale (off-scale spacing, fixed-px widths),
// and @media blocks for breakpoint overrides.
//
// Tachyons is a fixed-scale library — it does NOT support
// arbitrary-value brackets. So the honest, idiomatic split is:
//   • on-scale values  → real Tachyons tokens (pa3, w-100, flex)
//   • off-scale values → plain CSS in a base <style> block
//   • breakpoints      → plain CSS in @media blocks
// This mirrors how Tachyons is designed to be used: utilities
// for the 90%, hand-written CSS for the rest. The IR is the
// single source of truth; the functor just picks the dialect.
// ============================================================

import type { OutputFunctor, RenderOutput, RenderMetadata, LayoutIR, LayoutNode } from './ir.js'
import { diffBreakpoint, renderProps } from './node-style.js'

export const TachyonsFunctor: OutputFunctor<RenderOutput> = {
  name: 'tachyons',

  render(ir: LayoutIR): RenderOutput {
    const warnings: string[] = []
    let nodeCount = 0
    let maxDepth = 0

    const walk = (node: LayoutNode, depth: number) => {
      nodeCount++
      if (depth > maxDepth) maxDepth = depth
      for (const c of node.constraints) {
        if (c.type === 'never') {
          warnings.push(`Runtime check needed: '${node.id}' ${c.violation} constraint.`)
        }
      }
      node.children.forEach(ch => walk(ch, depth + 1))
    }
    walk(ir.root, 0)

    // Collect off-scale (leftover) props per node for the base stylesheet.
    const leftover = new Map<string, Record<string, string>>()
    const emitter = (node: LayoutNode): string[] => {
      const [classes, left] = buildClasses(node)
      if (Object.keys(left).length > 0) leftover.set(node.id, left)
      return classes
    }
    generateHTML(ir.root, emitter)

    const baseBlocks: string[] = []
    baseBlocks.push('/* Tachyons: off-scale values */')
    for (const [id, props] of leftover) {
      baseBlocks.push(`.${id} {\n${renderProps(props)}\n}`)
    }

    // Breakpoints as @media blocks.
    for (const bp of ir.breakpoints) {
      const diff = diffBreakpoint(ir.root, bp.root)
      const nonEmpty = new Map([...diff].filter(([, p]) => Object.values(p).some(v => v !== '')))
      if (nonEmpty.size === 0) continue
      const lines: string[] = []
      lines.push(`@media (max-width: ${bp.minWidth}px) /* ${bp.name} */ {`)
      for (const [id, props] of nonEmpty) {
        lines.push(`  .${id} {`)
        lines.push(renderProps(props).split('\n').map(l => '  ' + l).join('\n'))
        lines.push(`  }`)
      }
      lines.push('}')
      baseBlocks.push(lines.join('\n'))
    }

    return {
      html: generateHTML(ir.root, (node) => buildClasses(node)[0]),
      stylesheet: baseBlocks.join('\n\n'),
      metadata: { functor: 'tachyons', nodeCount, maxDepth, warnings },
    }
  },
}

function generateHTML(node: LayoutNode, emitter: (n: LayoutNode) => string[], depth: number = 0): string {
  const indent = '  '.repeat(depth + 1)
  const classes = emitter(node)
  const classAttr = `class="${node.id} ${classes.join(' ')}"`
  if (node.children.length === 0) {
    return `${indent}<div ${classAttr} data-box-id="${node.id}"></div>`
  }
  const lines: string[] = []
  lines.push(`${indent}<div ${classAttr} data-box-id="${node.id}">`)
  node.children.forEach(ch => lines.push(generateHTML(ch, emitter, depth + 1)))
  lines.push(`${indent}</div>`)
  return lines.join('\n')
}

/**
 * Returns [tachyonsClasses, leftoverCSSProps]. Tachyons tokens are
 * emitted when the value sits on its fixed scale; everything else
 * falls into the leftover map for plain CSS.
 */
function buildClasses(node: LayoutNode): [string[], Record<string, string>] {
  const classes: string[] = []
  const left: Record<string, string> = {}

  if (node.children.length > 0) {
    classes.push('flex')
    const flowDir = node.layout.direction
      ?? node.children.find(c => c.layout.direction)?.layout.direction
    if (flowDir === 'row') {
      classes.push('flex-row', 'flex-wrap')
    } else {
      classes.push('flex-column')
    }
    // Tachyons has no gap utility → leftover.
    if (node.layout.gap && node.layout.gap > 0) {
      left.gap = `${node.layout.gap}px`
    }
  }

  if (node.layout.placement === 'attach' && node.layout.edge) {
    applyAttachClasses(node.layout.edge, classes)
  }

  // Sizing. Skip the token when it's just `auto` (Tachyons default)
  // but always emit a leftover declaration for off-scale values.
  const w = sizingToTachy(node.sizing.width)
  if (w && w.token !== 'auto') classes.push(`w-${w.token}`)
  if (w && w.leftover) left.width = w.leftover
  const h = sizingToTachy(node.sizing.height)
  if (h && h.token !== 'auto') classes.push(`h-${h.token}`)
  if (h && h.leftover) left.height = h.leftover

  // Spacing — Tachyons scale: 0,1(.25),2(.5),3(1),4(2),5(4),6(8),7(16) rem.
  const p = node.spacing.padding
  if (p.top === p.right && p.right === p.bottom && p.bottom === p.left) {
    const t = pxToTachySpacing(p.top)
    if (t !== null) classes.push(`pa${t}`)
    else if (p.top) left.padding = `${p.top}px`
  } else {
    const pt = pxToTachySpacing(p.top); if (pt !== null) classes.push(`pt${pt}`); else if (p.top) left['padding-top'] = `${p.top}px`
    const pr = pxToTachySpacing(p.right); if (pr !== null) classes.push(`pr${pr}`); else if (p.right) left['padding-right'] = `${p.right}px`
    const pb = pxToTachySpacing(p.bottom); if (pb !== null) classes.push(`pb${pb}`); else if (p.bottom) left['padding-bottom'] = `${p.bottom}px`
    const pl = pxToTachySpacing(p.left); if (pl !== null) classes.push(`pl${pl}`); else if (p.left) left['padding-left'] = `${p.left}px`
  }

  return [classes, left]
}

function applyAttachClasses(edge: string, classes: string[]): void {
  switch (edge) {
    case 'fill': classes.push('w-100', 'h-100'); break
    case 'fill-top': classes.push('w-100'); break
    case 'fill-bottom': classes.push('w-100'); break
    case 'fill-left': classes.push('h-100'); break
    case 'fill-right': classes.push('h-100'); break
    default: break
  }
}

// Tachyons widths: percentages map to w-10..w-90, w-third, w-two-thirds, w-100.
interface TachyResult { token: string; leftover: string | null }

function sizingToTachy(s: { kind: string; mode?: string; value?: number }): TachyResult | null {
  if (s.kind === 'fluid' && s.mode === 'auto') return { token: 'auto', leftover: null }
  if (s.kind === 'fluid' && s.mode === 'percent') {
    const v = s.value ?? 0
    if (v === 100) return { token: '100', leftover: null }
    if (v === 50) return { token: '50', leftover: null }
    if (v >= 10 && v <= 90 && v % 5 === 0) return { token: `${v}`, leftover: null }
    return { token: 'auto', leftover: `${v}%` }
  }
  if (s.kind === 'fixed') return { token: 'auto', leftover: `${s.value ?? 0}px` }
  // fr / vw / vh have no Tachyons token → pure leftover.
  if (s.kind === 'fluid' && (s.mode === 'fr' || s.mode === 'vw' || s.mode === 'vh')) {
    const unit = s.mode === 'fr' ? 'fr' : s.mode
    return { token: 'auto', leftover: `${s.value ?? 0}${unit}` }
  }
  return { token: 'auto', leftover: null }
}

function pxToTachySpacing(px: number): string | null {
  const scale: Record<number, string> = {
    0: '0', 4: '1', 8: '2', 16: '3', 32: '4', 64: '5', 128: '6', 256: '7',
  }
  return px === 0 ? null : (scale[px] ?? null)
}
