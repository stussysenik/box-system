// ============================================================
// BOX SYSTEM — Tailwind CSS Functor
// Consumes LayoutIR, emits Tailwind utility class strings.
// Proves the "any CSS library" architecture: same IR,
// different output target.
// ============================================================

import type { OutputFunctor, RenderOutput, RenderMetadata, LayoutIR, LayoutNode } from './ir.js'

export const TailwindFunctor: OutputFunctor<RenderOutput> = {
  name: 'tailwind',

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
      for (const child of node.children) walk(child, depth + 1)
    }
    walk(ir.root, 0)

    return {
      html: generateHTML(ir.root),
      stylesheet: '/* Tailwind: no stylesheet needed — utility classes only */',
      metadata: {
        functor: 'tailwind',
        nodeCount,
        maxDepth,
        warnings,
      },
    }
  },
}

function generateHTML(node: LayoutNode, depth: number = 0): string {
  const indent = '  '.repeat(depth + 1)
  const classes = buildClasses(node)
  const hasChildren = node.children.length > 0

  const classAttr = 'class="' + node.id + ' ' + classes.join(' ') + '"'

  if (!hasChildren) {
    return indent + '<div ' + classAttr + ' data-box-id="' + node.id + '"></div>'
  }

  const lines: string[] = []
  lines.push(indent + '<div ' + classAttr + ' data-box-id="' + node.id + '">')
  for (const child of node.children) {
    lines.push(generateHTML(child, depth + 1))
  }
  lines.push(indent + '</div>')
  return lines.join('\n')
}

function buildClasses(node: LayoutNode): string[] {
  const classes: string[] = []

  // Layout mode
  if (node.children.length > 0) {
    classes.push('grid')
    if (node.layout.placement === 'flow') {
      if (node.layout.direction === 'row') {
        classes.push('grid-flow-col')
      } else {
        classes.push('grid-flow-row')
      }
      // Auto track sizing
      const tracks = node.children.map(c => {
        const s = node.layout.direction === 'row' ? c.sizing.width : c.sizing.height
        return sizingToTailwind(s)
      })
      // Use arbitrary value for track list
      if (node.layout.direction === 'row') {
        classes.push('grid-cols-[' + tracks.join('_') + ']')
      } else {
        classes.push('grid-rows-[' + tracks.join('_') + ']')
      }
    // Gap from parent's layout
    if (node.layout.gap && node.layout.gap > 0) {
      classes.push('gap-' + pxToTailwindGap(node.layout.gap))
    }
    }
  }

  // Sizing
  const w = sizingToTailwind(node.sizing.width)
  if (w) classes.push('w-[' + w + ']')
  const h = sizingToTailwind(node.sizing.height)
  if (h) classes.push('h-[' + h + ']')

  // Spacing
  const p = node.spacing.padding
  if (p.top === p.right && p.right === p.bottom && p.bottom === p.left && p.top > 0) {
    classes.push('p-' + pxToTailwindSpacing(p.top))
  } else {
    if (p.top > 0) classes.push('pt-' + pxToTailwindSpacing(p.top))
    if (p.right > 0) classes.push('pr-' + pxToTailwindSpacing(p.right))
    if (p.bottom > 0) classes.push('pb-' + pxToTailwindSpacing(p.bottom))
    if (p.left > 0) classes.push('pl-' + pxToTailwindSpacing(p.left))
  }

  return classes
}

function sizingToTailwind(s: { kind: string; mode?: string; value?: number }): string {
  if (s.kind === 'fixed') return s.value + 'px'
  if (s.kind === 'fluid') {
    if (s.mode === 'auto') return 'auto'
    if (s.mode === 'fr' && s.value !== undefined) return 'calc(100% * ' + s.value + ')'
    if (s.mode === 'percent' && s.value !== undefined) return s.value + '%'
    if (s.mode === 'vw' && s.value !== undefined) return s.value + 'vw'
    if (s.mode === 'vh' && s.value !== undefined) return s.value + 'vh'
  }
  return 'auto'
}

function pxToTailwindSpacing(px: number): string {
  // Tailwind's default spacing scale: 0,1,1.5,2,2.5,3,3.5,4,5,6,7,8,9,10,11,12,14,16,20,24,28,32,36,40,44,48,52,56,60,64,72,80,96
  const scale: Record<number, string> = {
    0: '0', 1: 'px', 2: '0.5', 4: '1', 6: '1.5', 8: '2', 10: '2.5',
    12: '3', 14: '3.5', 16: '4', 20: '5', 24: '6', 28: '7', 32: '8',
    36: '9', 40: '10', 44: '11', 48: '12', 56: '14', 64: '16', 80: '20',
    96: '24', 112: '28', 128: '32',
  }
  return scale[px] ?? (px + 'px')
}

function pxToTailwindGap(px: number): string {
  return pxToTailwindSpacing(px)
}
