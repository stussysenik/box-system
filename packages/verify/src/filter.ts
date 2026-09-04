// ============================================================
// BOX SYSTEM — Violation Filter
// The raw telemetry auditor flags every parent->child pair as an
// "overlap", because a child's rect always intersects its parent's
// rect. Containment is correct layout, not a collision, so these
// are false positives that must be removed before the result drives
// an AI self-correction loop. Otherwise NO nested layout could ever
// verify as valid.
//
// This filter is the verify layer's responsibility: it turns raw
// geometry into actionable feedback. The raw `report` is preserved
// unchanged for debugging; only the derived `violations` view is
// filtered.
// ============================================================

import type { Violation } from './types.js'

export interface ElementRect {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** True if outer fully contains inner (touching edges counts as contained). */
function containsOuter(
  outer: { x: number; y: number; width: number; height: number },
  inner: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    inner.x >= outer.x &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y >= outer.y &&
    inner.y + inner.height <= outer.y + outer.height
  )
}

/**
 * Extracts the "other" element name from an overlap detail string.
 * Detail form: "Elements 'a' and 'b' overlap". Returns null if the
 * format is unexpected.
 */
function overlappingPartnerName(v: Violation): string | null {
  const match = v.detail.match(/Elements '([^']+)' and '([^']+)' overlap/)
  if (!match) return null
  const a = match[1]
  const b = match[2]
  if (a === undefined || b === undefined) return null
  return a === v.element ? b : b === v.element ? a : null
}

/**
 * Filters a list of violations down to the actionable set.
 *
 * Removes overlap false positives caused by parent->child containment.
 * The telemetry emits one overlap per colliding pair, naming only the
 * lower-index element, so we resolve the partner's rect from the
 * supplied element map and test geometric containment in both
 * directions. Overflow and clip violations are always kept — they
 * represent genuine layout breakage regardless of hierarchy.
 *
 * @param violations  Raw violations from the telemetry auditor.
 * @param elements    The audited elements (id + bounding rect), used
 *                    to resolve each overlap partner's geometry.
 */
export function filterViolations(
  violations: ReadonlyArray<Violation>,
  elements: ReadonlyArray<ElementRect>,
): Violation[] {
  const rectById = new Map<string, ElementRect>()
  for (const e of elements) rectById.set(e.id, e)

  const namedRect = (v: Violation): ElementRect => {
    const m = v.metrics.elementRect
    return { id: v.element, x: m.x, y: m.y, width: m.w, height: m.h }
  }

  return violations.filter((v) => {
    // Non-overlap violations are always actionable.
    if (v.type !== 'overlap') return true

    const partnerName = overlappingPartnerName(v)
    if (!partnerName) return true // unexpected format: keep, don't hide

    const partner = rectById.get(partnerName)
    if (!partner) return true // partner not found: keep to be safe

    const self = namedRect(v)
    // Containment in either direction means parent->child, not a collision.
    if (containsOuter(partner, self) || containsOuter(self, partner)) {
      return false
    }
    return true
  })
}
