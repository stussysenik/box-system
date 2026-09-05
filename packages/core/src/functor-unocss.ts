// ============================================================
// BOX SYSTEM — UnoCSS (Wind preset) Functor
// Emits UnoCSS utility-class strings for the base layout, plus
// a plain @media stylesheet for breakpoint overrides.
//
// Why hybrid: UnoCSS's breakpoints are fixed (sm/md/lg/xl/2xl),
// but box.md breakpoints are arbitrary widths. Utility prefixes
// can't express structural restyling at a custom viewport, so
// breakpoints fall back to a scoped @media block. The base layout
// stays pure utility — UnoCSS scans the class strings and
// generates exactly the CSS needed, no bloat.
// ============================================================

import type { OutputFunctor, RenderOutput, RenderMetadata, LayoutIR, LayoutNode } from './ir.js'
import { diffBreakpoint, renderProps } from './node-style.js'

export const UnoCSSFunctor: OutputFunctor<RenderOutput> = {
  name: 'unocss',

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

    // Breakpoint overrides as a plain @media stylesheet block.
    const mediaBlocks: string[] = []
    for (const bp of ir.breakpoints) {
      const diff = diffBreakpoint(ir.root, bp.root)
      const nonEmpty = new Map([...diff].filter(([, p]) => Object.values(p).some(v => v !== '')))
      if (nonEmpty.size === 0) continue
      const lines: string[] = []
      lines.push(`@media (max-width: ${bp.minWidth}px) /* ${bp.name} */ {`)
      for (const [id, props] of nonEmpty) {
        const body = renderProps(props)
        lines.push(`  .${id} {`)
        lines.push(body.split('\n').map(l => '  ' + l).join('\n'))
        lines.push(`  }`)
      }
      lines.push('}')
      mediaBlocks.push(lines.join('\n'))
    }

    const stylesheet = mediaBlocks.join('\n\n')
    const preamble = '/* UnoCSS: utility classes below are scanned by UnoCSS — no base stylesheet needed */'
    const fullStylesheet = stylesheet ? `${preamble}\n\n${stylesheet}` : preamble

    return {
      html: generateHTML(ir.root),
      stylesheet: fullStylesheet,
      metadata: { functor: 'unocss', nodeCount, maxDepth, warnings },
    }
  },
}

function generateHTML(node: LayoutNode, depth: number = 0): string {
  const indent = '  '.repeat(depth + 1)
  const classes = buildClasses(node)
  const classAttr = `class="${node.id} ${classes.join(' ')}"`
  if (node.children.length === 0) {
    return `${indent}<div ${classAttr} data-box-id="${node.id}"></div>`
  }
  const lines: string[] = []
  lines.push(`${indent}<div ${classAttr} data-box-id="${node.id}">`)
  node.children.forEach(ch => lines.push(generateHTML(ch, depth + 1)))
  lines.push(`${indent}</div>`)
  return lines.join('\n')
}

function buildClasses(node: LayoutNode): string[] {
  const classes: string[] = []

  if (node.children.length > 0) {
    classes.push('grid')
    const flowDir = node.layout.direction
      ?? node.children.find(c => c.layout.direction)?.layout.direction
    if (flowDir === 'row') {
      classes.push('grid-flow-row')
      const cols = node.children.map(c => sizingToUno(c.sizing.width))
      classes.push(`grid-cols-[${cols.join('_')}]`)
    } else if (flowDir === 'column' || !flowDir) {
      classes.push('grid-flow-col')
      const rows = node.children.map(c => sizingToUno(c.sizing.height))
      classes.push(`grid-rows-[${rows.join('_')}]`)
    }
    if (node.layout.gap && node.layout.gap > 0) {
      classes.push(`gap-${pxToSpacing(node.layout.gap)}`)
    }
  }

  // Attach edges → position/sizing utilities.
  if (node.layout.placement === 'attach' && node.layout.edge) {
    applyAttachClasses(node.layout.edge, classes)
  }

  // Sizing
  const w = sizingToUno(node.sizing.width)
  if (w !== 'auto') classes.push(`w-[${w}]`)
  const h = sizingToUno(node.sizing.height)
  if (h !== 'auto') classes.push(`h-[${h}]`)

  // Spacing
  const p = node.spacing.padding
  if (p.top === p.right && p.right === p.bottom && p.bottom === p.left && p.top > 0) {
    classes.push(`p-${pxToSpacing(p.top)}`)
  } else {
    if (p.top > 0) classes.push(`pt-${pxToSpacing(p.top)}`)
    if (p.right > 0) classes.push(`pr-${pxToSpacing(p.right)}`)
    if (p.bottom > 0) classes.push(`pb-${pxToSpacing(p.bottom)}`)
    if (p.left > 0) classes.push(`pl-${pxToSpacing(p.left)}`)
  }

  return classes
}

function applyAttachClasses(edge: string, classes: string[]): void {
  switch (edge) {
    case 'fill': classes.push('w-full', 'h-full'); break
    case 'fill-top': classes.push('w-full', 'sticky', 'top-0'); break
    case 'fill-bottom': classes.push('w-full', 'sticky', 'bottom-0'); break
    case 'fill-left': classes.push('h-full', 'sticky', 'left-0'); break
    case 'fill-right': classes.push('h-full', 'sticky', 'right-0'); break
    case 'top': classes.push('sticky', 'top-0'); break
    case 'bottom': classes.push('sticky', 'bottom-0'); break
    case 'left': classes.push('sticky', 'left-0'); break
    case 'right': classes.push('sticky', 'right-0'); break
  }
}

function sizingToUno(s: { kind: string; mode?: string; value?: number }): string {
  if (s.kind === 'fixed') return `${s.value}px`
  if (s.kind === 'fluid') {
    if (s.mode === 'auto') return 'auto'
    if (s.mode === 'fr') return `calc(100%*${s.value})`
    if (s.mode === 'percent') return `${s.value}%`
    if (s.mode === 'vw') return `${s.value}vw`
    if (s.mode === 'vh') return `${s.value}vh`
  }
  return 'auto'
}

function pxToSpacing(px: number): string {
  // UnoCSS/Wind spacing scale: 1 = 0.25rem (4px). Integer multiples
  // of 4 map cleanly; others fall back to arbitrary value.
  const scale: Record<number, string> = {
    0: '0', 1: 'px', 4: '1', 6: '1.5', 8: '2', 10: '2.5',
    12: '3', 14: '3.5', 16: '4', 20: '5', 24: '6', 28: '7', 32: '8',
    36: '9', 40: '10', 44: '11', 48: '12', 56: '14', 64: '16', 80: '20',
    96: '24', 112: '28', 128: '32',
  }
  return scale[px] ?? `[${px}px]`
}
