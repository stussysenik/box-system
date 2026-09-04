// ============================================================
// BOX SYSTEM — Vanilla CSS Functor
// Consumes LayoutIR, emits plain CSS + semantic HTML.
// This is the default/baseline output target.
// ============================================================

import type { OutputFunctor, RenderOutput, RenderMetadata, LayoutIR, LayoutNode } from './ir.js'

export const CSSFunctor: OutputFunctor<RenderOutput> = {
  name: 'vanilla-css',

  render(ir: LayoutIR): RenderOutput {
    const warnings: string[] = []
    let nodeCount = 0
    let maxDepth = 0

    // Generate CSS for the root + recursively for children
    const cssBlocks: string[] = []
    cssBlocks.push('/* BOX SYSTEM — Generated CSS */')
    cssBlocks.push('.box-system { display: grid; width: 100%; height: 100%; }')

    const walk = (node: LayoutNode, depth: number) => {
      nodeCount++
      if (depth > maxDepth) maxDepth = depth

      cssBlocks.push(generateNodeCSS(node))

      // Warnings for nodes with constraints that can't be verified at compile time
      for (const c of node.constraints) {
        if (c.type === 'never' && c.violation === 'overflow') {
          warnings.push(`Verify at runtime: '${node.id}' must never overflow (constraint cannot be proven statically without viewport info).`)
        }
      }

      for (const child of node.children) {
        walk(child, depth + 1)
      }
    }

    walk(ir.root, 0)

    return {
      html: generateHTML(ir.root),
      stylesheet: cssBlocks.join('\n\n'),
      metadata: {
        functor: 'vanilla-css',
        nodeCount,
        maxDepth,
        warnings,
      },
    }
  },
}

function generateNodeCSS(node: LayoutNode): string {
  const lines: string[] = []
  lines.push('.' + node.id + ' {')

  // Sizing
  const w = sizingToCSS(node.sizing.width)
  const h = sizingToCSS(node.sizing.height)
  if (w !== 'auto') lines.push('  width: ' + w + ';')
  if (h !== 'auto') lines.push('  height: ' + h + ';')

  // Spacing
  const p = node.spacing.padding
  const m = node.spacing.margin
  if (p.top || p.right || p.bottom || p.left) {
    lines.push('  padding: ' + p.top + 'px ' + p.right + 'px ' + p.bottom + 'px ' + p.left + 'px;')
  }
  if (m.top || m.right || m.bottom || m.left) {
    lines.push('  margin: ' + m.top + 'px ' + m.right + 'px ' + m.bottom + 'px ' + m.left + 'px;')
  }

  // Layout mode
  if (node.children.length > 0) {
    lines.push('  display: grid;')
    lines.push('  box-sizing: border-box;')

    // Flow direction: prefer parent's own layout, fall back to children
    const flowDir = node.layout.direction ?? node.children.find(c => c.layout.direction)?.layout.direction
    if (flowDir) {
      lines.push('  grid-auto-flow: ' + flowDir + ';')
      const trackProp = flowDir === 'row' ? 'grid-auto-columns' : 'grid-auto-rows'
      const tracks = node.children.map(c => sizingToCSS(flowDir === 'row' ? c.sizing.width : c.sizing.height))
      lines.push('  ' + trackProp + ': ' + tracks.join(' ') + ';')
    }

    // Gap lives on the parent's layout (propagated during IR build)
    if (node.layout.gap && node.layout.gap > 0) {
      lines.push('  gap: ' + node.layout.gap + 'px;')
    }
  } else {
    lines.push('  box-sizing: border-box;')
  }

  lines.push('}')
  return lines.join('\n')
}

function sizingToCSS(s: { kind: string; mode?: string; value?: number }): string {
  if (s.kind === 'fluid') {
    if (s.mode === 'auto') return 'auto'
    if (s.mode === 'fr' && s.value !== undefined) return s.value + 'fr'
    if (s.mode === 'percent' && s.value !== undefined) return s.value + '%'
    if (s.mode === 'vw' && s.value !== undefined) return s.value + 'vw'
    if (s.mode === 'vh' && s.value !== undefined) return s.value + 'vh'
    return 'auto'
  }
  return s.value + 'px'
}

function generateHTML(node: LayoutNode, depth: number = 0): string {
  const indent = '  '.repeat(depth + 1)
  const hasChildren = node.children.length > 0

  if (!hasChildren) {
    return indent + '<div class="' + node.id + '" data-box-id="' + node.id + '"></div>'
  }

  const lines: string[] = []
  lines.push(indent + '<div class="' + node.id + '" data-box-id="' + node.id + '">')
  for (const child of node.children) {
    lines.push(generateHTML(child, depth + 1))
  }
  lines.push(indent + '</div>')
  return lines.join('\n')
}
