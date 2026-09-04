// ============================================================
// BOX SYSTEM — Telemetry Auditor (box.js)
// Reads live DOM geometry, detects structural violations,
// emits structured JSON for AI agent correction.
// Target: <15KB compressed, <2ms execution.
// ============================================================

// ── Types ───────────────────────────────────────────────────

export interface TelemetryReport {
  readonly timestamp: number
  readonly viewport: { readonly width: number; readonly height: number }
  readonly elements: ReadonlyArray<ElementTelemetry>
  readonly violations: ReadonlyArray<Violation>
  readonly valid: boolean
}

export interface ElementTelemetry {
  readonly id: string
  readonly boundingRect: DOMRectReadOnly
  readonly scrollWidth: number
  readonly scrollHeight: number
  readonly clientWidth: number
  readonly clientHeight: number
  readonly overflowX: boolean
  readonly overflowY: boolean
}

export interface Violation {
  readonly type: 'overflow' | 'overlap' | 'clip'
  readonly element: string
  readonly detail: string
  readonly metrics: {
    readonly elementRect: { x: number; y: number; w: number; h: number }
    readonly parentRect: { x: number; y: number; w: number; h: number } | null
  }
}

// ── Geometry Primitives ─────────────────────────────────────

function rectsOverlap(a: DOMRectReadOnly, b: DOMRectReadOnly): boolean {
  return !(
    a.right <= b.left ||
    a.left >= b.right ||
    a.bottom <= b.top ||
    a.top >= b.bottom
  )
}

function containsOuter(outer: DOMRectReadOnly, inner: DOMRectReadOnly): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  )
}

// ── Core Auditor ────────────────────────────────────────────

/**
 * Audits all elements with a `data-box-id` attribute.
 * Call this inside a browser context (Playwright page.evaluate,
 * or directly in the page).
 *
 * @param root - Root element to audit (default: document)
 * @returns Structured telemetry report
 */
export function auditLayout(root: ParentNode = document): TelemetryReport {
  const startTime = performance.now()
  const elements = Array.from(root.querySelectorAll('[data-box-id]'))
  const telemetry: ElementTelemetry[] = []
  const violations: Violation[] = []

  // Stage 1: Read geometry for each element
  for (const el of elements) {
    const id = el.getAttribute('data-box-id')!
    const rect = el.getBoundingClientRect()
    const parent = el.parentElement
    const parentRect = parent?.getBoundingClientRect() ?? null

    const tel: ElementTelemetry = {
      id,
      boundingRect: rect,
      scrollWidth: el.scrollWidth,
      scrollHeight: el.scrollHeight,
      clientWidth: el.clientWidth,
      clientHeight: el.clientHeight,
      overflowX: el.scrollWidth > el.clientWidth,
      overflowY: el.scrollHeight > el.clientHeight,
    }
    telemetry.push(tel)

    // Check overflow: content exceeds visible bounds
    if (tel.overflowX || tel.overflowY) {
      violations.push({
        type: 'overflow',
        element: id,
        detail: tel.overflowX && tel.overflowY
          ? `Content overflows both axes (scroll: ${el.scrollWidth}x${el.scrollHeight}, client: ${el.clientWidth}x${el.clientHeight})`
          : tel.overflowX
            ? `Horizontal overflow (scrollWidth ${el.scrollWidth}px > clientWidth ${el.clientWidth}px)`
            : `Vertical overflow (scrollHeight ${el.scrollHeight}px > clientHeight ${el.clientHeight}px)`,
        metrics: {
          elementRect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
          parentRect: parentRect ? { x: parentRect.x, y: parentRect.y, w: parentRect.width, h: parentRect.height } : null,
        },
      })
    }

    // Check containment: element must fit inside parent
    if (parentRect && !containsOuter(parentRect, rect)) {
      violations.push({
        type: 'overflow',
        element: id,
        detail: `Element extends beyond parent boundary ` +
          `(element: [${rect.left},${rect.top},${rect.right},${rect.bottom}], ` +
          `parent: [${parentRect.left},${parentRect.top},${parentRect.right},${parentRect.bottom}])`,
        metrics: {
          elementRect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
          parentRect: { x: parentRect.x, y: parentRect.y, w: parentRect.width, h: parentRect.height },
        },
      })
    }
  }

  // Stage 2: Check pairwise overlaps
  for (let i = 0; i < telemetry.length; i++) {
    for (let j = i + 1; j < telemetry.length; j++) {
      const a = telemetry[i]!
      const b = telemetry[j]!
      if (rectsOverlap(a.boundingRect, b.boundingRect)) {
        violations.push({
          type: 'overlap',
          element: a.id,
          detail: `Elements '${a.id}' and '${b.id}' overlap`,
          metrics: {
            elementRect: { x: a.boundingRect.x, y: a.boundingRect.y, w: a.boundingRect.width, h: a.boundingRect.height },
            parentRect: null,
          },
        })
      }
    }
  }

  const elapsed = performance.now() - startTime

  return {
    timestamp: Date.now(),
    viewport: { width: window.innerWidth, height: window.innerHeight },
    elements: telemetry,
    violations,
    valid: violations.length === 0,
  }
}

/**
 * Serializes a telemetry report to the compact JSON format
 * that gets piped back to the AI agent as a tool response.
 */
export function serializeReport(report: TelemetryReport): string {
  return JSON.stringify({
    v: 1,                    // protocol version
    t: report.timestamp,
    vp: report.viewport,
    ok: report.valid,
    vl: report.violations.map(v => ({
      t: v.type[0],          // 'o' | 'v' | 'c'
      e: v.element,
      d: v.detail,
    })),
    el: report.elements.map(e => ({
      i: e.id,
      r: [e.boundingRect.x, e.boundingRect.y, e.boundingRect.width, e.boundingRect.height],
    })),
  })
}
