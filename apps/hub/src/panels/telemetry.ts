import { auditLayout, serializeReport } from '@box-system/telemetry'
import type { Panel } from './landing.js'

export const mountTelemetry: Panel = (el) => {
  el.innerHTML = `
    <div class="panel">
      <h1>Telemetry Auditor</h1>
      <p class="lead">Reads live DOM geometry; detects overflow, overlap, clip. Runs in &lt;2ms, no build step.</p>

      <div class="row" style="margin-bottom:16px">
        <button class="btn" id="tel-run">▶ audit live DOM now</button>
        <span class="spacer"></span>
        <span class="muted small">audits every <code>data-box-id</code> node in this page</span>
      </div>

      <div class="grid cols-3" id="tel-stats" style="margin-bottom:16px"></div>

      <div class="grid cols-2">
        <div class="card">
          <h2>Violations</h2>
          <div id="tel-violations"></div>
        </div>
        <div class="card">
          <h2>Serialized (agent payload)</h2>
          <pre id="tel-json">click "audit live DOM now"</pre>
        </div>
      </div>
    </div>
  `

  const run = el.querySelector<HTMLButtonElement>('#tel-run')!
  const stats = el.querySelector<HTMLElement>('#tel-stats')!
  const violations = el.querySelector<HTMLElement>('#tel-violations')!
  const json = el.querySelector<HTMLElement>('#tel-json')!

  run.onclick = () => {
    const report = auditLayout(document)

    stats.innerHTML = `
      <div class="stat"><div class="num">${report.elements.length}</div><div class="lbl">Elements</div></div>
      <div class="stat"><div class="num">${report.violations.length}</div><div class="lbl">Violations</div></div>
      <div class="stat"><div class="num">${report.valid ? '✓' : '✗'}</div><div class="lbl">${report.valid ? 'Valid' : 'Invalid'}</div></div>
    `

    if (report.violations.length === 0) {
      violations.innerHTML = `<div class="status ok"><span class="dot"></span><span>No violations — layout is clean.</span></div>`
    } else {
      violations.innerHTML = report.violations.map(v => `
        <div style="margin-bottom:10px">
          <span class="badge" style="color:${
            v.type === 'overflow' ? '#dc2626' : v.type === 'overlap' ? '#d97706' : '#7c3aed'
          };border-color:currentColor;background:transparent">${v.type}</span>
          <span class="mono small">${v.element}</span>
          <div class="muted small" style="margin-top:4px">${escapeHtml(v.detail)}</div>
        </div>
      `).join('')
    }

    json.textContent = serializeReport(report)
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
}
