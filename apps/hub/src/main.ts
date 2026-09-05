// ============================================================
// BOX SYSTEM — Hub entry point
//
// Bootstraps the dogfood shell: imports the compiled .box layout
// (html + css), injects it, then builds the nav and mounts
// interactive panels into `stage`.
// ============================================================

import './hub.css'
import { html, css } from './hub.box'
import { subsystems } from './registry.js'
import type { Panel } from './panels/landing.js'
import { mountLanding } from './panels/landing.js'

// ── Inject the compiled box shell ─────────────────────────────
const root = document.getElementById('hub-root')!

// The engine's CSS. Scoped to .box-system; appended before our own
// chrome CSS so panel styles win where they overlap.
const engineStyle = document.createElement('style')
engineStyle.textContent = css
document.head.appendChild(engineStyle)

// The engine's HTML tree (header > body > nav > stage).
root.innerHTML = html

// ── Resolve the shell nodes the engine built ──────────────────
// The functor emits data-box-id on every node — that's our hook.
function byId(id: string): HTMLElement {
  const el = root.querySelector<HTMLElement>(`[data-box-id="${id}"]`)
  if (!el) throw new Error(`box node not found: ${id}`)
  return el
}

const headerEl = byId('header')
const navEl = byId('nav')
const stageEl = byId('stage')

// ── Header: brand + live subsystem count ──────────────────────
headerEl.innerHTML = `
  <div class="hub-brand">
    <span class="mark">box</span>
    <span>Valoric Hub</span>
    <small>· one plane for every subsystem</small>
  </div>
  <div class="hub-count">${subsystems.length} subsystems</div>
`

// ── Nav ───────────────────────────────────────────────────────
function clearStage() {
  stageEl.innerHTML = ''
}

function mountPanel(id: string) {
  clearStage()
  const mount: Panel = id === 'landing' ? mountLanding : subsystems.find(s => s.id === id)!.mount
  mount(stageEl)
}

// Build nav buttons (landing first, then each subsystem).
type NavItem = { id: string; label: string; kind?: 'live' | 'node' }
const items: NavItem[] = [
  { id: 'landing', label: 'Overview' },
  ...subsystems.map(s => ({ id: s.id, label: s.title, kind: s.kind })),
]

const buttons = new Map<string, HTMLButtonElement>()

for (const item of items) {
  if (item.id !== 'landing' && item.kind) {
    const sep = document.createElement('div')
    sep.className = 'nav-label'
    sep.textContent = item.kind === 'live' ? 'Live in browser' : 'Node / CLI'
    navEl.appendChild(sep)
  }

  const btn = document.createElement('button')
  btn.dataset.id = item.id
  btn.innerHTML = `<span class="dot"></span><span>${item.label}</span>`
  btn.onclick = () => setActive(item.id)
  navEl.appendChild(btn)
  buttons.set(item.id, btn)
}

function setActive(id: string) {
  for (const [bid, btn] of buttons) btn.classList.toggle('active', bid === id)
  mountPanel(id)
}

// ── Boot ──────────────────────────────────────────────────────
setActive('landing')
