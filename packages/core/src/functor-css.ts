// ============================================================
// BOX SYSTEM — Vanilla CSS Functor
// Consumes LayoutIR, emits plain CSS + semantic HTML.
// Base layout → plain rules. Breakpoints → @media blocks that
// override only the properties that actually changed.
// ============================================================

import type { OutputFunctor, RenderOutput, RenderMetadata, LayoutIR, LayoutNode } from './ir.js'
import { nodeStyle, diffBreakpoint, renderProps, flatten } from './node-style.js'

export const CSSFunctor: OutputFunctor<RenderOutput> = {
  name: 'vanilla-css',

  render(ir: LayoutIR): RenderOutput {
    const warnings: string[] = []
    let nodeCount = 0
    let maxDepth = 0

    const cssBlocks: string[] = []
    cssBlocks.push('/* BOX SYSTEM — Generated CSS */')
    cssBlocks.push('.box-system { display: grid; width: 100%; height: 100%; }')

    const walk = (node: LayoutNode, depth: number) => {
      nodeCount++
      if (depth > maxDepth) maxDepth = depth
      cssBlocks.push(renderNodeCSS(node))
      for (const c of node.constraints) {
        if (c.type === 'never' && c.violation === 'overflow') {
          warnings.push(`Verify at runtime: '${node.id}' must never overflow (constraint cannot be proven statically without viewport info).`)
        }
      }
      node.children.forEach(ch => walk(ch, depth + 1))
    }
    walk(ir.root, 0)

    // Breakpoints: emit a @media block per breakpoint containing
    // only the per-node property diffs.
    for (const bp of ir.breakpoints) {
      const diff = diffBreakpoint(ir.root, bp.root)
      const nonEmpty = new Map([...diff].filter(([, p]) => hasRealDeclarations(p)))
      if (nonEmpty.size === 0) continue
      cssBlocks.push(renderBreakpointBlock(bp.name, bp.minWidth, nonEmpty))
    }

    return {
      html: generateHTML(ir.root),
      stylesheet: cssBlocks.join('\n\n'),
      metadata: { functor: 'vanilla-css', nodeCount, maxDepth, warnings },
    }
  },
}

function renderNodeCSS(node: LayoutNode): string {
  const props = nodeStyle(node)
  const body = renderProps(props)
  if (!body) return `.${node.id} { /* no declarations */ }`
  return `.${node.id} {\n${body}\n}`
}

function hasRealDeclarations(props: Record<string, string>): boolean {
  return Object.values(props).some(v => v !== '')
}

function renderBreakpointBlock(
  name: string,
  width: number,
  diff: Map<string, Record<string, string>>,
): string {
  const lines: string[] = []
  lines.push(`@media (max-width: ${width}px) /* ${name} */ {`)
  for (const [id, props] of diff) {
    const body = renderProps(props)
    if (!body) continue
    lines.push(`  .${id} {`)
    lines.push(body.split('\n').map(l => '  ' + l).join('\n'))
    lines.push(`  }`)
  }
  lines.push('}')
  return lines.join('\n')
}

function generateHTML(node: LayoutNode, depth: number = 0): string {
  const indent = '  '.repeat(depth + 1)
  if (node.children.length === 0) {
    return indent + '<div class="' + node.id + '" data-box-id="' + node.id + '"></div>'
  }
  const lines: string[] = []
  lines.push(indent + '<div class="' + node.id + '" data-box-id="' + node.id + '">')
  node.children.forEach(ch => lines.push(generateHTML(ch, depth + 1)))
  lines.push(indent + '</div>')
  return lines.join('\n')
}
