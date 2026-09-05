// ============================================================
// BOX SYSTEM — Core Compiler panel
//
// LIVE. Edits box.md in the left pane; the right pane renders
// the compiled HTML in a sandboxed iframe. The live agent loop
// runs on every valid compile: render → audit → suggest → show.
// Tabs expose the IR, the generated CSS, and any errors.
// ============================================================

import { compileBox } from '@box-system/core'
import { auditLayout } from '@box-system/telemetry'
import { deriveSuggestions } from '@box-system/verify/browser'
import type { Panel } from './landing.js'

interface Example { readonly name: string; readonly src: string }

const EXAMPLES: Example[] = [
  {
    name: 'Sidebar Layout',
    src: `box root { size: 100% x 100%; padding: 16px }
box header { size: auto x 56px; padding: 0 16px }
box content { size: 1fr x auto; padding: 16px }
box sidebar { size: 200px x auto; padding: 12px }

root -> down header
root -> down content
content -> right sidebar

at mobile(768) {
  content -> down sidebar
  sidebar { size: auto x auto }
}`,
  },
  {
    name: 'App Shell',
    src: `box root { size: 100% x 100%; padding: 16px }
box header { size: auto x 64px; padding: 0 24px }
box sidebar { size: 280px x auto; padding: 16px }
box main { size: 1fr x auto; padding: 24px }
box card { size: auto x auto; padding: 16px }

root -> down header
root -> down sidebar
sidebar -> right main gap: 16px
main -> down card gap: 12px

where card never overflow`,
  },
  {
    name: 'Dashboard',
    src: `box root { size: 100% x 100%; padding: 16px }
box navbar { size: auto x 56px; padding: 0 24px }
box content { size: auto x 1fr; padding: 24px }
box card { size: 1fr x 180px; padding: 20px }
box metric { size: auto x auto }
box label { size: auto x auto }

root -> down navbar
root -> down content
content -> right card gap: 20px wrap
card -> down metric
metric -> down label gap: 4px

where card never overlap`,
  },
  {
    name: 'Card Grid',
    src: `box root { size: 100% auto; padding: 32px }
box card { size: 300px x 380px; padding: 16px }
box image { size: auto x 180px }
box body { size: auto x auto; padding: 12px 0 }
box title { size: auto x auto }
box desc { size: auto x auto }
box actions { size: auto x 44px }
box button { size: 120px x 40px }

root -> right card gap: 24px wrap
card -> down image
image -> down body
body -> down title
title -> down desc gap: 8px
desc -> down actions
actions -> right button

where card never overlap`,
  },
  {
    name: 'Auth Screen',
    src: `box root { size: 100% x 100% }
box card { size: 420px x auto; padding: 48px }
box brand { size: auto x auto }
box title { size: auto x auto }
box subtitle { size: auto x auto }
box form { size: auto x auto }
box field { size: auto x 64px; padding: 8px 0 }
box label { size: auto x auto }
box input { size: auto x 48px }
box submit { size: auto x 52px }

card >> center root
card -> down brand
brand -> down title gap: 4px
title -> down subtitle gap: 24px
subtitle -> down form
form -> down field
field -> down label
label -> down input gap: 8px
input -> down submit gap: 24px

where card fits root`,
  },
]

const SAMPLE = EXAMPLES[0]!.src

type Tab = 'preview' | 'ir' | 'css' | 'errors'

export const mountCore: Panel = (el) => {
  el.innerHTML = `
    <div class="panel">
      <h1>Core Compiler</h1>
      <p class="lead">box.md → parse → IR → functor → HTML + CSS. Edit below; it compiles on every keystroke. The live loop audits the render and surfaces fix instructions.</p>
      <div class="grid cols-2">
        <div>
          <div class="row" style="margin-bottom:4px">
            <label class="lbl" style="margin:0">box.md source</label>
            <span class="spacer"></span>
            <select id="core-preset" class="btn secondary" style="padding:3px 8px;font-size:12px">
              ${EXAMPLES.map((e, i) => `<option value="${i}">${e.name}</option>`).join('')}
            </select>
          </div>
          <textarea id="core-src" spellcheck="false">${escapeHtml(SAMPLE)}</textarea>
          <div class="row" style="margin-top:8px">
            <span id="core-status" class="status ok"><span class="dot"></span><span>clean</span></span>
            <span class="spacer"></span>
            <span id="core-meta" class="muted small mono"></span>
          </div>
        </div>
        <div>
          <div class="row" style="margin-bottom:8px">
            <span class="lbl" style="margin:0">Output</span>
            <span class="spacer"></span>
            <div class="row" id="core-tabs" style="gap:4px">
              <button class="btn secondary" data-tab="preview">preview</button>
              <button class="btn secondary" data-tab="ir">IR</button>
              <button class="btn secondary" data-tab="css">CSS</button>
              <button class="btn secondary" data-tab="errors">errors</button>
            </div>
          </div>
          <div id="core-out"></div>
        </div>
      </div>
    </div>
  `

  const src = el.querySelector<HTMLTextAreaElement>('#core-src')!
  const out = el.querySelector<HTMLElement>('#core-out')!
  const status = el.querySelector<HTMLElement>('#core-status')!
  const meta = el.querySelector<HTMLElement>('#core-meta')!
  const tabs = el.querySelectorAll<HTMLButtonElement>('#core-tabs button')
  const preset = el.querySelector<HTMLSelectElement>('#core-preset')!

  let active: Tab = 'preview'

  function setTab(t: Tab) {
    active = t
    for (const b of tabs) b.classList.toggle('active', b.dataset.tab === t)
    render()
  }

  for (const b of tabs) b.onclick = () => setTab(b.dataset.tab as Tab)

  preset.onchange = () => {
    src.value = EXAMPLES[Number(preset.value)]!.src
    render()
  }

  function render() {
    const result = compileBox(src.value)

    // Status + meta
    const errs = result.errors.filter(e => e.startsWith('Error:'))
    const warns = result.errors.length - errs.length
    if (errs.length === 0) {
      status.className = 'status ok'
      status.innerHTML = `<span class="dot"></span><span>${warns > 0 ? `${warns} warning${warns === 1 ? '' : 's'}` : 'compiles clean'}</span>`
    } else {
      status.className = 'status err'
      status.innerHTML = `<span class="dot"></span><span>${errs.length} error${errs.length === 1 ? '' : 's'}</span>`
    }
    meta.textContent = `${result.ir.root.children.length} top-level · ${countNodes(result.ir.root)} nodes · ${result.ir.breakpoints.length} bp`

    // Output pane
    if (active === 'preview') {
      const doc = `<!doctype html><html><head><style>${baseCss()}${result.output.css}</style></head><body><div class="box-system">${result.output.html}</div></body></html>`
      out.innerHTML = `<iframe class="preview-frame" id="core-preview-frame"></iframe>
                       <div id="core-audit" style="margin-top:12px"></div>`
      const frame = out.querySelector<HTMLIFrameElement>('#core-preview-frame')!
      const auditEl = out.querySelector<HTMLElement>('#core-audit')!
      frame.onload = () => runAudit(frame, auditEl)
      frame.srcdoc = doc
    } else if (active === 'ir') {
      out.innerHTML = `<pre>${escapeHtml(JSON.stringify(result.ir, null, 2))}</pre>`
    } else if (active === 'css') {
      out.innerHTML = `<pre>${escapeHtml(result.output.css)}</pre>`
    } else {
      if (result.errors.length === 0) {
        out.innerHTML = `<div class="status ok"><span class="dot"></span><span>No errors or warnings.</span></div>`
      } else {
        out.innerHTML = `<pre>${escapeHtml(result.errors.join('\n'))}</pre>`
      }
    }
  }

  src.addEventListener('input', render)
  setTab('preview')
}

// ── Live agent loop: render → audit → suggest ────────────────

function runAudit(frame: HTMLIFrameElement, el: HTMLElement) {
  const doc = frame.contentDocument
  if (!el) return

  let report
  try {
    report = auditLayout(doc ?? undefined)
  } catch {
    // iframe not ready or empty
    el.innerHTML = `<div class="muted small">audit: render not ready</div>`
    return
  }

  const suggestions = deriveSuggestions(report.violations)

  // Highlight violating elements inside the iframe.
  const violIds = new Set(report.violations.map(v => v.element))
  if (violIds.size > 0 && doc) {
    const style = doc.createElement('style')
    style.textContent = Array.from(violIds).map(id =>
      `[data-box-id="${cssEscape(id)}"] { outline: 2px solid #ef4444 !important; outline-offset: -2px; }`,
    ).join('\n')
    doc.head.appendChild(style)
  }

  // Loop state + suggestions
  if (report.valid) {
    el.innerHTML = `<div class="status ok"><span class="dot"></span><span>valid ✓ — layout satisfies all constraints</span></div>`
  } else {
    el.innerHTML = `
      <div class="status err"><span class="dot"></span><span>${report.violations.length} violation${report.violations.length > 1 ? 's' : ''} · ${suggestions.length} suggestion${suggestions.length > 1 ? 's' : ''}</span></div>
      ${suggestions.map(s => `
        <div style="margin-top:10px">
          <span class="badge" style="color:#fca5a5;border-color:#7f1d1d;background:#2d0a0a">${s.kind}</span>
          <span class="mono small">${escapeHtml(s.element)}</span>
          <div class="muted small" style="margin-top:4px">${escapeHtml(s.problem)}</div>
          <div class="small" style="margin-top:2px;color:#a78bfa">→ ${escapeHtml(s.instruction)}</div>
        </div>
      `).join('')}
    `
  }
}

// ── helpers ──────────────────────────────────────────────────

function countNodes(n: { children: readonly any[] }): number {
  return 1 + n.children.reduce((a, c) => a + countNodes(c), 0)
}

function baseCss(): string {
  return `
    *,*::before,*::after{box-sizing:border-box}
    html,body{margin:0;padding:0;width:100%;height:100%}
    body{background:#f8fafc;font:14px system-ui,sans-serif}
    [data-box-id]{background:#e0f2fe;border:1px solid #7dd3fc;border-radius:6px}
    [data-box-id] [data-box-id]{background:#fef9c3;border-color:#fcd34d}
    [data-box-id] [data-box-id] [data-box-id]{background:#dcfce7;border-color:#86efac}
  `
}

function cssEscape(s: string): string {
  // Minimal escape for attribute selectors: quotes and backslashes.
  return s.replace(/["\\]/g, '\\$&')
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
}
