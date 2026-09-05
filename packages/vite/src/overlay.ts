// ============================================================
// BOX SYSTEM — Dev Verification Overlay
//
// A framework-agnostic panel that mounts into any page during
// dev, runs the telemetry auditor against the LIVE dom, and
// draws geometry over the real elements:
//   green outline  = clean
//   red outline    = violation (overflow / overlap / clip)
//
// Reuses auditLayout() from @box-system/telemetry — no new
// verification logic here, only the visual surface. This is
// the trunk that both greenfield (.box) and brownfield (any
// existing page) feed into.
//
// Injected by the Vite plugin. Self-contained: one class, no
// build step in the host app, cleans up after itself.
// ============================================================

import { auditLayout } from '@box-system/telemetry'
import type { TelemetryReport, Violation } from '@box-system/telemetry'

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

interface ElementGeom {
  id: string
  rect: Rect
}

export interface OverlayOptions {
  /** Re-audit on this ms interval. Default: 500 */
  readonly pollMs?: number
  /** Initial viewport width to emulate (0 = use current). */
  readonly width?: number
  /** Start collapsed. Default: false */
  readonly collapsed?: boolean
}

/**
 * Mounts the live verification overlay. Returns a disposer.
 *
 * The overlay reads geometry from the real page (not the box.md
 * source), so it catches what actually renders — the source of
 * truth for "is this layout correct."
 */
export function mountVerificationOverlay(options: OverlayOptions = {}): () => void {
  const pollMs = options.pollMs ?? 500

  const ui = buildUI(options.collapsed ?? false)
  document.body.appendChild(ui.root)

  let report: TelemetryReport | null = null
  let elements: ElementGeom[] = []

  // ── Geometry overlays (absolutely-positioned outlines) ──────
  const overlayLayer = document.createElement('div')
  overlayLayer.setAttribute('data-box-overlay', 'geometry')
  Object.assign(overlayLayer.style, {
    position: 'fixed', inset: '0', pointerEvents: 'none',
    zIndex: '2147483646', // just below the panel
  } as CSSStyleDeclaration)
  document.body.appendChild(overlayLayer)

  function clearOutlines() {
    overlayLayer.innerHTML = ''
  }

  function drawOutlines(elements: ElementGeom[], violations: ReadonlyArray<Violation>) {
    clearOutlines()
    const violated = new Set(violations.map((v) => v.element))
    const rootRect = document.documentElement.getBoundingClientRect()
    for (const el of elements) {
      const box = document.createElement('div')
      const bad = violated.has(el.id)
      box.setAttribute('data-box-hit', el.id)
      Object.assign(box.style, {
        position: 'absolute',
        left: `${el.rect.x - rootRect.left}px`,
        top: `${el.rect.y - rootRect.top}px`,
        width: `${el.rect.w}px`,
        height: `${el.rect.h}px`,
        outline: `2px solid ${bad ? '#ef4444' : '#22c55e'}`,
        outlineOffset: '-2px',
        borderRadius: '2px',
        boxSizing: 'border-box',
        transition: 'outline-color 120ms',
      } as CSSStyleDeclaration)
      box.title = bad ? `violation: ${el.id}` : el.id
      overlayLayer.appendChild(box)

      // label chip
      const chip = document.createElement('span')
      chip.textContent = el.id
      Object.assign(chip.style, {
        position: 'absolute',
        left: `${el.rect.x - rootRect.left}px`,
        top: `${el.rect.y - rootRect.top - 16}px`,
        font: '10px/1 ui-monospace, monospace',
        padding: '1px 4px',
        borderRadius: '3px',
        color: '#fff',
        background: bad ? '#ef4444' : '#22c55e',
        whiteSpace: 'nowrap',
      } as CSSStyleDeclaration)
      overlayLayer.appendChild(chip)
    }
  }

  // ── Audit run ───────────────────────────────────────────────
  function refresh() {
    report = auditLayout(document)
    elements = report.elements.map((e) => ({
      id: e.id,
      rect: { x: e.boundingRect.x, y: e.boundingRect.y, w: e.boundingRect.width, h: e.boundingRect.height },
    }))
    drawOutlines(elements, report.violations)
    renderPanel(ui, report, elements)
  }

  refresh()
  const timer = window.setInterval(refresh, pollMs)

  // Re-audit on resize / route change / DOM mutation (common after HMR)
  window.addEventListener('resize', refresh)
  const observer = new MutationObserver(() => refresh())
  observer.observe(document.body, { subtree: true, childList: true, attributes: false })

  // ── Viewport scrubber (responsive testing without devtools) ──
  if (options.width) {
    applyViewport(options.width)
  }

  return () => {
    clearInterval(timer)
    window.removeEventListener('resize', refresh)
    observer.disconnect()
    ui.root.remove()
    overlayLayer.remove()
  }
}

// ── Viewport emulation (best-effort: resizes the html root) ───
function applyViewport(width: number) {
  document.documentElement.style.maxWidth = `${width}px`
  document.documentElement.style.overflowX = 'auto'
  window.dispatchEvent(new Event('resize'))
}

// ── Panel UI ──────────────────────────────────────────────────
interface Panel {
  root: HTMLDivElement
  status: HTMLDivElement
  list: HTMLUListElement
  count: HTMLSpanElement
  toggle: HTMLButtonElement
  viewport: HTMLInputElement
}

function buildUI(collapsed: boolean): Panel {
  const root = document.createElement('div')
  root.setAttribute('data-box-overlay', 'panel')

  const style = document.createElement('style')
  style.textContent = `
    [data-box-overlay="panel"] {
      position: fixed; right: 12px; bottom: 12px; z-index: 2147483647;
      font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #e5e7eb; background: #0b0f17ee; border: 1px solid #1f2937;
      border-radius: 10px; box-shadow: 0 8px 30px #0008;
      width: 280px; max-height: 60vh; display: flex; flex-direction: column;
      overflow: hidden;
    }
    [data-box-overlay="panel"] * { box-sizing: border-box; }
    .bx-head { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid #1f2937; }
    .bx-dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }
    .bx-title { flex: 1; font-weight: 600; }
    .bx-count { opacity: .7; }
    .bx-btn { background: none; border: 1px solid #374151; color: #e5e7eb; border-radius: 6px; padding: 2px 8px; cursor: pointer; font: inherit; }
    .bx-btn:hover { background: #111827; }
    .bx-body { overflow: auto; }
    .bx-empty { padding: 14px 12px; color: #22c55e; }
    .bx-v { padding: 8px 10px; border-bottom: 1px solid #111827; }
    .bx-v:last-child { border-bottom: none; }
    .bx-vk { display:inline-block; font-size:10px; padding:1px 5px; border-radius:4px; margin-right:6px; text-transform:uppercase; letter-spacing:.04em; }
    .bx-vk.overflow { background:#7f1d1d; color:#fca5a5; }
    .bx-vk.overlap { background:#78350f; color:#fcd34d; }
    .bx-vk.clip { background:#4c1d95; color:#c4b5fd; }
    .bx-vid { color:#fca5a5; }
    .bx-vd { color:#9ca3af; margin-top: 2px; }
    .bx-vp { padding: 6px 10px; border-top: 1px solid #1f2937; display: flex; align-items: center; gap: 8px; }
    .bx-vp input { width: 100%; }
    .bx-vp span { white-space: nowrap; opacity: .7; }
    .bx-collapsed .bx-body, .bx-collapsed .bx-vp { display: none; }
  `
  root.appendChild(style)

  const head = document.createElement('div')
  head.className = 'bx-head'

  const dot = document.createElement('div')
  dot.className = 'bx-dot'
  dot.style.background = '#6b7280'

  const title = document.createElement('div')
  title.className = 'bx-title'
  title.textContent = 'box verify'

  const count = document.createElement('span')
  count.className = 'bx-count'
  count.textContent = '—'

  const toggle = document.createElement('button')
  toggle.className = 'bx-btn'
  toggle.textContent = collapsed ? '▸' : '▾'
  toggle.onclick = () => {
    const c = root.classList.toggle('bx-collapsed')
    toggle.textContent = c ? '▸' : '▾'
  }

  head.append(dot, title, count, toggle)

  const body = document.createElement('div')
  body.className = 'bx-body'

  const vp = document.createElement('div')
  vp.className = 'bx-vp'
  const vpLabel = document.createElement('span')
  vpLabel.textContent = 'vp'
  const vpInput = document.createElement('input')
  vpInput.type = 'range'
  vpInput.min = '320'
  vpInput.max = '1440'
  vpInput.value = String(window.innerWidth)
  vpInput.oninput = () => applyViewport(Number(vpInput.value))
  const vpVal = document.createElement('span')
  vpVal.style.minWidth = '3ch'
  vpVal.textContent = `${window.innerWidth}`
  vpInput.addEventListener('input', () => { vpVal.textContent = vpInput.value })
  vp.append(vpLabel, vpInput, vpVal)

  root.append(head, body, vp)
  if (collapsed) root.classList.add('bx-collapsed')

  return { root, status: dot, list: body as unknown as HTMLUListElement, count, toggle, viewport: vpInput }
}

function renderPanel(ui: Panel, report: TelemetryReport, _elements: ReadonlyArray<ElementGeom>) {
  ui.count.textContent = `${report.violations.length} violation${report.violations.length === 1 ? '' : 's'}`
  ui.status.style.background = report.valid ? '#22c55e' : '#ef4444'
  ui.list.innerHTML = ''

  if (report.valid) {
    const ok = document.createElement('div')
    ok.className = 'bx-empty'
    ok.textContent = '✓ layout valid — no overflow, overlap, or clip'
    ui.list.appendChild(ok)
    return
  }

  for (const v of report.violations.slice(0, 50)) {
    const row = document.createElement('div')
    row.className = 'bx-v'

    const kind = document.createElement('span')
    kind.className = `bx-vk ${v.type}`
    kind.textContent = v.type

    const id = document.createElement('span')
    id.className = 'bx-vid'
    id.textContent = v.element

    const detail = document.createElement('div')
    detail.className = 'bx-vd'
    detail.textContent = v.detail

    row.append(kind, id, detail)
    ui.list.appendChild(row)
  }
}
