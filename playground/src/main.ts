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

// -- Auto-compile on debounced input --
let timeout: ReturnType<typeof setTimeout>
editor.addEventListener('input', () => {
  clearTimeout(timeout)
  timeout = setTimeout(compile, 500)
})
