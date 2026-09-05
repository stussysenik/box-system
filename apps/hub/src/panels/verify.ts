// ============================================================
// BOX SYSTEM — Verify Loop panel
//
// LIVE core + CLI for the full loop. The pure part of verify —
// deriveSuggestions — runs live in-browser: audit the page DOM,
// feed violations to deriveSuggestions, show fix instructions.
// The headless render (renderAndAudit) needs Chromium — the
// exact command is shown for that path.
// ============================================================

import { auditLayout } from '@box-system/telemetry'
import { deriveSuggestions } from '@box-system/verify/browser'
import type { Panel } from './landing.js'

export const mountVerify: Panel = (el) => {
  el.innerHTML = `
    <div class="panel">
      <h1>Verify Loop</h1>
      <p class="lead">The auditor reads the live DOM; deriveSuggestions turns violations into fix instructions. Run the live core below, or the full headless loop in CI.</p>

      <div class="card">
        <h2>Live loop <span class="badge live"><span class="d"></span>live</span></h2>
        <p>Audit this page's real DOM and surface fix instructions — no node process, no reload.</p>
        <div class="row" style="margin-top:10px">
          <button class="btn" id="verify-run">▶ audit live DOM + suggest fixes</button>
          <span class="spacer"></span>
          <span id="verify-state" class="muted small"></span>
        </div>
        <div id="verify-results" style="margin-top:14px"></div>
      </div>

      <div class="card">
        <h2>The agent self-correction loop</h2>
        <div class="kv">
          <dt>1. compile</dt><dd>box.md → HTML + CSS (core)</dd>
          <dt>2. render</dt><dd>headless Chromium mounts the page at a target viewport</dd>
          <dt>3. audit</dt><dd><code>auditLayout()</code> reads live geometry → violations</dd>
          <dt>4. suggest</dt><dd><code>deriveSuggestions()</code> turns violations into edits</dd>
          <dt>5. correct</dt><dd>agent applies edits; loop until valid (or budget exhausted)</dd>
        </div>
        <div class="status ok" style="margin-top:12px"><span class="dot"></span><span>Source of truth is the rendered DOM, not the source text.</span></div>
      </div>

      <div class="grid cols-2">
        <div class="card">
          <h2>API surface</h2>
          <pre>import {
  verifyLayout,        // full loop: render → audit → suggest
  renderAndAudit,      // render in headless Chromium + audit
  createAgentTool,     // expose as a tool an LLM can call
  deriveSuggestions,   // violations → concrete edits
  filterViolations,    // focus the agent (e.g. overflow only)
} from '@box-system/verify'</pre>
        </div>

        <div class="card">
          <h2>Full loop <span class="badge node"><span class="d"></span>terminal</span></h2>
          <p>Needs playwright-core + a Chromium install:</p>
          <pre>pnpm add -w playwright-core
pnpm playwright install chromium

# verify a .box file at a viewport
npx tsx scripts/verify.ts App.box --viewport 1280x720

# as an agent tool (JSON in → edits out)
npx tsx scripts/verify.ts App.box --agent</pre>
        </div>
      </div>
    </div>
  `

  const run = el.querySelector<HTMLButtonElement>('#verify-run')!
  const state = el.querySelector<HTMLElement>('#verify-state')!
  const results = el.querySelector<HTMLElement>('#verify-results')!

  run.onclick = () => {
    const report = auditLayout(document)
    const suggestions = deriveSuggestions(report.violations)

    if (report.valid) {
      state.textContent = 'clean'
      results.innerHTML = `<div class="status ok"><span class="dot"></span><span>layout is clean — introduce a violation to see suggestions.</span></div>`
      return
    }

    state.textContent = `${report.violations.length} violation${report.violations.length > 1 ? 's' : ''}`
    results.innerHTML = `
      <div class="status err"><span class="dot"></span><span>${report.violations.length} violation${report.violations.length > 1 ? 's' : ''} · ${suggestions.length} suggestion${suggestions.length > 1 ? 's' : ''}</span></div>
      ${suggestions.map(s => `
        <div style="margin-top:10px">
          <span class="badge" style="color:${
            s.kind === 'overflow' ? '#fca5a5' : s.kind === 'overlap' ? '#fcd34d' : '#c4b5fd'
          };border-color:currentColor;background:transparent">${s.kind}</span>
          <span class="mono small">${escapeHtml(s.element)}</span>
          <div class="muted small" style="margin-top:4px">${escapeHtml(s.problem)}</div>
          <div class="small" style="margin-top:2px;color:#a78bfa">→ ${escapeHtml(s.instruction)}</div>
        </div>
      `).join('')}
    `
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
}
