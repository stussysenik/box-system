// ============================================================
// BOX SYSTEM — React Style Object Functor
// Consumes LayoutIR, emits React/CSSProperties objects.
// Proves the architecture works for CSS-in-JS targets too.
// ============================================================

import type { OutputFunctor, RenderOutput, RenderMetadata, LayoutIR, LayoutNode } from './ir.js'

/**
 * Emits a React component module with inline style objects.
 * This functor proves the IR works for CSS-in-JS targets
 * (styled-components, emotion, vanilla React, etc.)
 */
export const StyleObjectFunctor: OutputFunctor<RenderOutput> = {
  name: 'react-style-objects',

  render(ir: LayoutIR): RenderOutput {
    const warnings: string[] = []
    let nodeCount = 0
    let maxDepth = 0

    const walk = (node: LayoutNode, depth: number) => {
      nodeCount++
      if (depth > maxDepth) maxDepth = depth
      for (const c of node.constraints) {
        if (c.type === 'never') {
          warnings.push(`Runtime check: '${node.id}' ${c.violation} constraint.`)
        }
      }
      for (const child of node.children) walk(child, depth + 1)
    }
    walk(ir.root, 0)

    return {
      html: generateComponent(ir.root),
      stylesheet: '/* Style objects: no stylesheet needed */',
      metadata: {
        functor: 'react-style-objects',
        nodeCount,
        maxDepth,
        warnings,
      },
    }
  },
}

function generateComponent(node: LayoutNode): string {
  const lines: string[] = []
  lines.push('// BOX SYSTEM — Generated React Component')
  lines.push('import React from "react"')
  lines.push('')
  lines.push('export function Layout() {')
  lines.push('  return (')
  lines.push(generateJSX(node, 2))
  lines.push('  )')
  lines.push('}')
  return lines.join('\n')
}

function generateJSX(node: LayoutNode, indent: number): string {
  const pad = '  '.repeat(indent)
  const style = buildStyleObject(node)
  const hasChildren = node.children.length > 0

  const styleStr = Object.entries(style)
    .map(([k, v]) => k + ': ' + (typeof v === 'string' ? "'" + v + "'" : v))
    .join(', ')

  if (!hasChildren) {
    return pad + '<div className="' + node.id + '" data-box-id="' + node.id + '" style={{' + styleStr + '}} />'
  }

  const lines: string[] = []
  lines.push(pad + '<div className="' + node.id + '" data-box-id="' + node.id + '" style={{' + styleStr + '}}>')
  for (const child of node.children) {
    lines.push(generateJSX(child, indent + 1))
  }
  lines.push(pad + '</div>')
  return lines.join('\n')
}

function buildStyleObject(node: LayoutNode): Record<string, string | number> {
  const style: Record<string, string | number> = {}

  // Sizing
  if (node.sizing.width.kind === 'fixed') {
    style.width = node.sizing.width.value + 'px'
  } else if (node.sizing.width.kind === 'fluid') {
    if (node.sizing.width.mode === 'fr' && node.sizing.width.value !== undefined) {
      style.width = 'calc(100% * ' + node.sizing.width.value + ')'
    } else if (node.sizing.width.mode === 'percent' && node.sizing.width.value !== undefined) {
      style.width = node.sizing.width.value + '%'
    } else if (node.sizing.width.mode !== 'auto') {
      style.width = node.sizing.width.value + node.sizing.width.mode
    }
  }

  if (node.sizing.height.kind === 'fixed') {
    style.height = node.sizing.height.value + 'px'
  } else if (node.sizing.height.kind === 'fluid') {
    if (node.sizing.height.mode === 'fr' && node.sizing.height.value !== undefined) {
      style.height = 'calc(100% * ' + node.sizing.height.value + ')'
    } else if (node.sizing.height.mode === 'percent' && node.sizing.height.value !== undefined) {
      style.height = node.sizing.height.value + '%'
    } else if (node.sizing.height.mode !== 'auto') {
      style.height = node.sizing.height.value + node.sizing.height.mode
    }
  }

  // Spacing
  const p = node.spacing.padding
  if (p.top || p.right || p.bottom || p.left) {
    style.padding = p.top + 'px ' + p.right + 'px ' + p.bottom + 'px ' + p.left + 'px'
  }
  const m = node.spacing.margin
  if (m.top || m.right || m.bottom || m.left) {
    style.margin = m.top + 'px ' + m.right + 'px ' + m.bottom + 'px ' + m.left + 'px'
  }

  // Layout
  if (node.children.length > 0) {
    style.display = 'grid'
    style.boxSizing = 'border-box'
    if (node.layout.direction) {
      style.gridAutoFlow = node.layout.direction
      const trackProp = node.layout.direction === 'row' ? 'gridAutoColumns' : 'gridAutoRows'
      const tracks = node.children.map(c => {
        const s = node.layout.direction === 'row' ? c.sizing.width : c.sizing.height
        if (s.kind === 'fixed') return s.value + 'px'
        if (s.kind === 'fluid' && s.mode === 'fr' && s.value !== undefined) return s.value + 'fr'
        if (s.kind === 'fluid' && s.mode === 'percent' && s.value !== undefined) return s.value + '%'
        return 'auto'
      })
      style[trackProp] = tracks.join(' ')
    }
    if (node.layout.gap && node.layout.gap > 0) {
      style.gap = node.layout.gap + 'px'
    }
  } else {
    style.boxSizing = 'border-box'
  }

  return style
}
