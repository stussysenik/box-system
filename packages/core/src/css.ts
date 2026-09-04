// ============================================================
// BOX SYSTEM - CSS Generator
// Translates a BoxDocument AST into semantic HTML + CSS.
// Uses CSS Grid for flow layouts, Flexbox for alignment.
// Zero dependencies.
// ============================================================

import type {
  BoxDocument,
  BoxObject,
  Length,
  Spacing,
  Relation,
  CompiledCSS,
} from './types.js'

// -- Length to CSS string -------------------------------------

function lengthToCSS(l: Length): string {
  switch (l.kind) {
    case 'auto': return 'auto'
    case 'px': return l.value + 'px'
    case 'percent': return l.value + '%'
    case 'vw': return l.value + 'vw'
    case 'vh': return l.value + 'vh'
    case 'em': return l.value + 'em'
    case 'fr': return l.value + 'fr'
  }
}

function spacingToCSS(s: Spacing, property: string): string {
  switch (s.kind) {
    case 'all': return property + ': ' + s.value + 'px;'
    case 'axis': return property + ': ' + s.vertical + 'px ' + s.horizontal + 'px;'
    case 'sides': return property + ': ' + s.top + 'px ' + s.right + 'px ' + s.bottom + 'px ' + s.left + 'px;'
  }
}

// -- Flow direction to grid template --------------------------

function flowToGrid(
  childRelations: ReadonlyArray<Relation>,
  objects: ReadonlyArray<BoxObject>,
): { direction: string; template: string[] } {
  // All child relations here are flows (pre-filtered)
  const firstFlow = childRelations[0]!.morphism
  const dir = firstFlow.type === 'flow' ? firstFlow.direction : 'down'

  const isHorizontal = dir === 'right' || dir === 'left'
  const direction = isHorizontal ? 'row' : 'column'

  const template: string[] = []
  for (const rel of childRelations) {
    if (rel.morphism.type !== 'flow') continue
    const child = objects.find(o => o.id === rel.object)
    if (child) {
      template.push(lengthToCSS(isHorizontal ? child.width : child.height))
    }
  }

  return { direction, template }
}

// -- Generate CSS for a single box ----------------------------

function generateBoxCSS(obj: BoxObject, allRelations: ReadonlyArray<Relation>, allObjects: ReadonlyArray<BoxObject>): string {
  const lines: string[] = []
  lines.push('.' + obj.id + ' {')

  if (obj.width.kind !== 'auto') lines.push('  width: ' + lengthToCSS(obj.width) + ';')
  if (obj.height.kind !== 'auto') lines.push('  height: ' + lengthToCSS(obj.height) + ';')

  lines.push('  ' + spacingToCSS(obj.padding, 'padding'))
  lines.push('  ' + spacingToCSS(obj.margin, 'margin'))

  if (obj.role === 'container') {
    lines.push('  display: grid;')
  }
  lines.push('  box-sizing: border-box;')

  // Filter to only flow relations where this box is the subject
  const childFlows = allRelations.filter(r => r.subject === obj.id && r.morphism.type === 'flow')

  if (childFlows.length > 0) {
    const { direction, template } = flowToGrid(childFlows, allObjects)
    lines.push('  grid-auto-flow: ' + direction + ';')
    if (direction === 'row') {
      lines.push('  grid-auto-columns: ' + template.join(' ') + ';')
    } else {
      lines.push('  grid-auto-rows: ' + template.join(' ') + ';')
    }

    const firstMorphism = childFlows[0]!.morphism
    const gap = firstMorphism.type === 'flow' ? firstMorphism.gap : 0
    if (gap > 0) lines.push('  gap: ' + gap + 'px;')

    if (firstMorphism.type === 'flow' && firstMorphism.wrap) {
      lines.push('  grid-auto-flow: ' + direction + ' dense;')
    }
  }

  lines.push('}')
  return lines.join('\n')
}

// -- Generate HTML structure ----------------------------------

function generateHTML(doc: BoxDocument): string {
  const children = new Set<string>()
  for (const r of doc.morphisms) {
    if (r.morphism.type === 'flow') children.add(r.object)
  }

  const roots = doc.objects.filter(o => !children.has(o.id))
  const leaves = doc.objects.filter(o => children.has(o.id))

  const lines: string[] = []
  lines.push('<div class="box-system">')
  for (const root of roots) {
    lines.push('  <div class="' + root.id + '">')
    for (const leaf of leaves) {
      lines.push('    <div class="' + leaf.id + '"></div>')
    }
    lines.push('  </div>')
  }
  lines.push('</div>')
  return lines.join('\n')
}

// -- Public API -----------------------------------------------

export function generateCSS(doc: BoxDocument): CompiledCSS {
  const warnings: string[] = []

  const connected = new Set<string>()
  for (const r of doc.morphisms) {
    connected.add(r.subject)
    connected.add(r.object)
  }
  for (const obj of doc.objects) {
    if (!connected.has(obj.id)) {
      warnings.push("Box '" + obj.id + "' has no relations - it will render but may not participate in layout.")
    }
  }

  const cssBlocks: string[] = []
  cssBlocks.push('/* BOX SYSTEM - Generated CSS */')
  cssBlocks.push('.box-system { display: grid; width: 100%; height: 100%; }')

  for (const obj of doc.objects) {
    cssBlocks.push(generateBoxCSS(obj, doc.morphisms, doc.objects))
  }

  return {
    html: generateHTML(doc),
    css: cssBlocks.join('\n\n'),
    warnings,
  }
}
