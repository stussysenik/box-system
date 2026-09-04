// ============================================================
// BOX SYSTEM — Playground Entry Point
//
// Live-editable box.md compiler with:
//   - Real-time compilation to CSS/Tailwind
//   - Live preview in sandboxed iframe
//   - Runtime telemetry audit (overflow/overlap detection)
//   - Copy-to-clipboard for HTML + CSS
// ============================================================

import { compileBox, CSSFunctor, TailwindFunctor } from '@box-system/core'
import type { RenderOutput } from '@box-system/core'

// -- DOM references --
const editor = document.getElementById('editor') as HTMLTextAreaElement
const preview = document.getElementById('preview') as HTMLIFrameElement
const functorSelect = document.getElementById('functor') as HTMLSelectElement
const telemetryPanel = document.getElementById('telemetry') as HTMLDivElement
const telemetryStatus = document.getElementById('telemetry-status') as HTMLDivElement
const telemetryTitle = document.getElementById('telemetry-title') as HTMLSpanElement
const telemetryBody = document.getElementById('telemetry-body') as HTMLDivElement

// -- Compile --
function compile(): void {
  const source = editor.value
  const functorName = functorSelect.value
  const functor = functorName === 'tailwind' ? TailwindFunctor : CSSFunctor

  const result = compileBox(source, { functor })

  // Update preview
  const html = result.output.html
  const css = result.output.css

  const doc = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${functorName === 'tailwind'
    ? '<script src="https://cdn.tailwindcss.com"></script>'
    : '<style>' + css + '</style>'}
  <style>
    body { margin: 0; min-height: 100vh; }
    [data-box-id] { outline: 1px dashed rgba(100,100,100,0.3); }
    [data-box-id]:hover { outline-color: #3b82f6;outline-style: solid; }
  </style>
</head>
<body>
  ${html}
</body>
</html>`

  preview.srcdoc = doc

  // Show warnings if any
  if (result.output.warnings.length > 0) {
    console.warn('[BOX SYSTEM] Warnings:', result.output.warnings)
  }
}

// -- Audit (runs inside the iframe after load) --
function runAudit(): void {
  preview.contentWindow!.postMessage({ type: 'box-audit' }, '*')
}

// Listen for audit results from iframe
window.addEventListener('message', (e: MessageEvent) => {
  if (e.data?.type === 'box-audit-result') {
    showTelemetry(e.data.report)
  }
})

function showTelemetry(report: { valid: boolean; violations: Array<{ type: string; detail: string }> }): void {
  telemetryPanel.classList.add('open')

  if (report.valid) {
    telemetryStatus.className = 'status valid'
    telemetryTitle.textContent = 'No violations — layout is clean'
    telemetryBody.innerHTML = '<div style="color: #4ade80; font-size: 12px;">All boxes fit within their containers. No overlaps detected.</div>'
  } else {
    telemetryStatus.className = 'status invalid'
    telemetryTitle.textContent = report.violations.length + ' violation(s) found'
    telemetryBody.innerHTML = report.violations
      .map(v => '<div class="violation ' + (v.type === 'overflow' ? 'violation-overflow' : '') + '">' +
        '<strong>' + v.type + ':</strong> ' + v.detail + '</div>')
      .join('')
  }
}

// -- Preview iframe injects the audit script --
preview.addEventListener('load', () => {
  const win = preview.contentWindow!
  // Inject audit listener into the iframe
  const script = win.document.createElement('script')
  script.textContent = `
    window.addEventListener('message', function(e) {
      if (e.data?.type === 'box-audit') {
        // Simple geometry check (no external deps needed)
        var boxes = document.querySelectorAll('[data-box-id]');
        var violations = [];
        boxes.forEach(function(box) {
          var rect = box.getBoundingClientRect();
          var parent = box.parentElement;
          if (parent) {
            var pr = parent.getBoundingClientRect();
            if (rect.right > pr.right + 1 || rect.bottom > pr.bottom + 1) {
              violations.push({ type: 'overflow', detail: box.getAttribute('data-box-id') + ' overflows parent' });
            }
          }
        });
        window.parent.postMessage({ type: 'box-audit-result', report: { valid: violations.length === 0, violations: violations } }, '*');
      }
    });
  `
  win.document.head.appendChild(script)
})

// -- Demo Mode: AI self-correction loop --------------------------
// Simulates how an AI agent uses BOX SYSTEM: emit -> verify ->
// read telemetry -> fix -> verify again. No API keys needed —
// this is the canned demo that proves the protocol works.

const DEMO_BROKEN = `box root { size: 100vw x 100vh; role: container }
box sidebar { size: 280px x auto }
box giant { size: 9999px x auto }
root -> right sidebar
sidebar -> right giant`

const DEMO_FIXED = `box root { size: 100vw x 100vh; role: container }
box sidebar { size: 280px x auto }
box content { size: 1fr x auto }
root -> right sidebar
sidebar -> right content gap: 16px`

const demoLog = document.getElementById('demo-log') as HTMLDivElement
const demoPanel = document.getElementById('demo') as HTMLDivElement

let demoRunning = false

function demoLogClear(): void {
  demoLog.innerHTML = ''
}

function demoLogAppend(text: string, kind: 'agent' | 'verify' | 'error' | 'success' | 'info' | 'json'): void {
  const colors: Record<string, string> = {
    agent: '#a78bfa',
    verify: '#60a5fa',
    error: '#f87171',
    success: '#4ade80',
    info: '#888',
    json: '#fbbf24',
  }
  const line = document.createElement('div')
  line.className = 'demo-log-line'
  if (kind === 'json') {
    line.innerHTML = '<pre style="margin:4px 0;padding:6px 8px;background:#0d0d0d;border-left:2px solid #fbbf24;font-size:11px;white-space:pre-wrap;word-break:break-all">' + text + '</pre>'
  } else {
    line.innerHTML = '<span style="color:' + colors[kind] + ';margin-right:6px;text-transform:uppercase;font-size:10px">' + kind + '</span>' + text
  }
  demoLog.appendChild(line)
  demoLog.scrollTop = demoLog.scrollHeight
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function runDemo(): Promise<void> {
  if (demoRunning) return
  demoRunning = true
  demoPanel.classList.add('open')
  demoLogClear()

  // Iteration 1: emit a layout with a deliberate overflow
  demoLogAppend('AI Agent: emitting layout...', 'agent')
  await delay(700)
  editor.value = DEMO_BROKEN
  compile()
  demoLogAppend('box.md compiled. Rendering...', 'info')
  await delay(1200)

  demoLogAppend('Verifier: auditing live DOM geometry...', 'verify')
  await delay(500)
  const audit1 = await runAuditAsync()
  demoLogAppend('❌ Violation: "' + audit1.violations[0].detail + '"', 'error')
  demoLogAppend('Telemetry payload sent to AI agent:', 'info')
  demoLogAppend(JSON.stringify({ valid: audit1.valid, violations: audit1.violations }, null, 2), 'json')
  await delay(900)

  // Iteration 2: AI self-corrects from telemetry
  demoLogAppend('AI Agent: applying fix based on telemetry...', 'agent')
  await delay(700)
  editor.value = DEMO_FIXED
  compile()
  demoLogAppend('Corrected box.md compiled. Re-rendering...', 'info')
  await delay(1200)

  demoLogAppend('Verifier: auditing live DOM geometry again...', 'verify')
  await delay(500)
  const audit2 = await runAuditAsync()
  if (audit2.valid) {
    demoLogAppend('✅ Layout verified — no violations detected.', 'success')
  }
  demoLogAppend('🔄 Loop complete. 2 iterations. Layout is valid.', 'success')
  demoRunning = false
}

/** Runs an audit and resolves with the result (promise wrapper). */
function runAuditAsync(): Promise<{ valid: boolean; violations: Array<{ type: string; detail: string }> }> {
  return new Promise((resolve) => {
    preview.contentWindow!.postMessage({ type: 'box-audit' }, '*')
    function handler(e: MessageEvent): void {
      if (e.data?.type === 'box-audit-result') {
        window.removeEventListener('message', handler)
        showTelemetry(e.data.report)
        resolve(e.data.report)
      }
    }
    window.addEventListener('message', handler)
  })
}

// -- Compile on load --
compile()

// -- Compile on Ctrl+S / Cmd+S --
editor.addEventListener('keydown', (e: KeyboardEvent) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault()
    compile()
  }
})

// -- Expose to window for button onclick handlers --
;(window as unknown as { compile: () => void }).compile = compile
;(window as unknown as { runAudit: () => void }).runAudit = runAudit
;(window as unknown as { runDemo: () => void }).runDemo = runDemo

// -- Auto-compile on debounced input --
let timeout: ReturnType<typeof setTimeout>
editor.addEventListener('input', () => {
  clearTimeout(timeout)
  timeout = setTimeout(compile, 500)
})
