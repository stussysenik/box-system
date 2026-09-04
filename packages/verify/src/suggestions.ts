// ============================================================
// BOX SYSTEM — Violation -> Fix Suggestion Mapping
// Translates raw telemetry violations into actionable,
// human-readable (and AI-actionable) fix instructions.
// ============================================================

import type { Violation, FixSuggestion } from './types.js'

/**
 * Derives fix suggestions from a list of telemetry violations.
 *
 * Each violation maps to a concrete instruction tuned to the
 * failure mode:
 *  - overflow (content exceeds box)  -> shrink content or grow box
 *  - overflow (box exceeds parent)   -> shrink box or grow parent
 *  - overlap                         -> increase gap / change flow direction
 *  - clip                            -> remove fixed clip or grow container
 *
 * The instruction strings are written so an LLM can apply them
 * directly as an edit to the offending box.md source.
 */
export function deriveSuggestions(violations: ReadonlyArray<Violation>): FixSuggestion[] {
  const suggestions: FixSuggestion[] = []

  for (const v of violations) {
    switch (v.type) {
      case 'overflow':
        suggestions.push(suggestOverflow(v))
        break
      case 'overlap':
        suggestions.push(suggestOverlap(v))
        break
      case 'clip':
        suggestions.push(suggestClip(v))
        break
    }
  }

  return suggestions
}

function suggestOverflow(v: Violation): FixSuggestion {
  // Two distinct overflow failure modes, distinguished by detail text.
  const exceedsParent = v.detail.includes('extends beyond parent boundary')
  const elementRect = v.metrics.elementRect
  const parentRect = v.metrics.parentRect

  if (exceedsParent && parentRect) {
    const overX = elementRect.w - parentRect.w
    const overY = elementRect.h - parentRect.h
    const axis = overX > 0 && overY > 0 ? 'both width and height'
      : overX > 0 ? 'width'
        : 'height'
    return {
      kind: 'overflow',
      element: v.element,
      problem: `Element '${v.element}' overflows its parent by ${axis} ` +
        `(${elementRect.w}x${elementRect.h} inside ${parentRect.w}x${parentRect.h}).`,
      instruction: `Reduce the ${axis} of box '${v.element}', or increase the ` +
        `size of its parent container so the child fits within ` +
        `${parentRect.w}x${parentRect.h}.`,
    }
  }

  // Content-driven overflow (scroll size > client size).
  return {
    kind: 'overflow',
    element: v.element,
    problem: `Content inside '${v.element}' overflows its box bounds.`,
    instruction: `Either reduce the content (text length / child count) of ` +
      `'${v.element}', allow scrolling via overflow:auto, or increase the ` +
      `box size to fit its content.`,
  }
}

function suggestOverlap(v: Violation): FixSuggestion {
  // Detail form: "Elements 'a' and 'b' overlap"
  const match = v.detail.match(/Elements '([^']+)' and '([^']+)' overlap/)
  const other = match?.[1] === v.element ? match?.[2] : match?.[1]
  return {
    kind: 'overlap',
    element: v.element,
    problem: other
      ? `Box '${v.element}' overlaps sibling '${other}'.`
      : `Box '${v.element}' overlaps another element.`,
    instruction: other
      ? `Increase the gap between '${v.element}' and '${other}', reduce ` +
        `their sizes, or change the parent flow direction so they no longer collide.`
      : `Increase the gap, reduce sizes, or change the flow direction so ` +
        `'${v.element}' no longer overlaps its sibling.`,
  }
}

function suggestClip(v: Violation): FixSuggestion {
  return {
    kind: 'clip',
    element: v.element,
    problem: `Box '${v.element}' is clipped by its container.`,
    instruction: `Increase the container size of '${v.element}', remove any ` +
      `fixed clip/overflow:hidden on the ancestor, or reduce the size of ` +
      `'${v.element}' so it fits within its parent.`,
  }
}
