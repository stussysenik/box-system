// ============================================================
// BOX SYSTEM — Violation Suggestions
// Maps runtime violations to actionable fix instructions
// that an AI agent can use to self-correct.
// ============================================================

import type { BoxDocument } from '@box-system/core'
import type { Violation } from './verify.js'

/**
 * Generates human-readable (and AI-actionable) suggestions
 * from a list of layout violations.
 */
export function generateSuggestions(
  violations: ReadonlyArray<Violation>,
  document: BoxDocument,
): ReadonlyArray<string> {
  const suggestions: string[] = []

  for (const v of violations) {
    switch (v.type) {
      case 'overflow':
        suggestions.push(suggestOverflowFix(v, document))
        break
      case 'overlap':
        suggestions.push(suggestOverlapFix(v, document))
        break
      case 'clip':
        suggestions.push(`Element '${v.element}' is clipped. Increase parent size or reduce padding/gap.`)
        break
    }
  }

  // Deduplicate
  return [...new Set(suggestions)]
}

function suggestOverflowFix(v: Violation, doc: BoxDocument): string {
  const obj = doc.objects.find(o => o.id === v.element)
  if (!obj) return `Element '${v.element}' overflows its parent. Reduce its size or increase parent size.`

  // Check if it's a width issue
  if (obj.width.kind === 'px') {
    return `'${v.element}' overflows horizontally (fixed width: ${obj.width.value}px). ` +
      `Either reduce the width, make it fluid (use 'auto' or 'fr'), or increase the parent container width.`
  }

  if (obj.width.kind === 'fr') {
    return `'${v.element}' overflows despite using ${obj.width.value}fr. ` +
      `The parent may be too narrow for the total fr distribution. Check sibling sizes.`
  }

  return `'${v.element}' overflows its parent. ${v.detail} — consider reducing padding, gap, or switching to a fluid width.`
}

function suggestOverlapFix(v: Violation, doc: BoxDocument): string {
  return `'${v.element}' overlaps a sibling. ${v.detail} — ` +
    `ensure all siblings flow in the same direction (-> right OR -> down, not both) and that their combined sizes fit within the parent.`
}
