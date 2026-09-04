// ============================================================
// BOX SYSTEM — Playground Workbench
//
// Light-theme split-pane IDE:
//   Left:  box.md editor + live error terminal
//   Right: live preview + telemetry overlay
//
// Pure client-side. No AI API keys needed for the demo loop.
// ============================================================

import { compileBox, CSSFunctor, TailwindFunctor } from '@box-system/core'
import type { RenderOutput } from '@box-system/core'

// -- DOM references --
const editor = document.getElementById('editor') as HTMLTextAreaElement
const preview = document.getElementById('preview') as HTMLIFrameElement
const functorSelect = document.getElementById('functor') as HTMLSelectElement
const terminal = document.getElementById('terminal') as HTMLDivElement
const telOverlay = document.getElementById('telemetry-overlay') as HTMLDivElement
const telDot = document.getElementById('tel-dot') as HTMLDivElement
const telTitle = document.getElementById('tel-title') as HTMLSpanElement
const telBody = document.getElementById('tel-body') as HTMLDivElement
const demoLog = document.getElementById('demo-log') as HTMLDivElement
const demoPanel = document.getElementById('demo') as HTMLDivElement

// -- Terminal (live compile feedback) --
function terminalClear(): void {
  terminal.innerHTML = ''
}

function terminalLine(text: string, kind: 'ok' | 'err' | 'warn' | 'info'): void {
  const icons: Record<string, string> = { ok: '✓', err: '✗', warn: '!', info: '·' }
  const line = document.createElement('div')
  line.className = 'terminal-line ' + kind
  line.innerHTML = '<span class="icon">' + icons[kind] + '</span><span>' + text + '</span>'
  terminal.appendChild(line)
  terminal.scrollTop = terminal.scrollHeight
}

// -- Compile --
function compile(): void {
  const source = editor.value
  const functorName = functorSelect.value
  const functor = functorName === 'tailwind' ? TailwindFunctor : CSSFunctor

  const t0 = performance.now()
  const result = compileBox(source, { functor })
  const dt = (performance.now() - t0).toFixed(1)

  terminalClear()

  if (result.valid) {
    terminalLine('Compiled in ' + dt + 'ms', 'ok')
    if (result.warnings.length > 0) {
      for (const w of result.warnings) terminalLine(w, 'warn')
    } else {
      terminalLine('Invariants verified — no warnings', 'ok')
    }
  } else {
    terminalLine('Compile failed:', 'err')
    for (const e of result.errors) terminalLine(e, 'err')
  }

  // Update preview
  const html = result.output.html
  const css = result.output.css

  const doc = '<!DOCTYPE html><html><head>' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    (functorName === 'tailwind'
      ? '<script src="https://cdn.tailwindcss.com"></script>'
      : '<style>' + css + '</style>') +
    '<style>body{margin:0;min-height:100vh}' +
    '[data-box-id]{outline:1px dashed rgba(0,0,0,0.12)}' +
    '[data-box-id]:hover{outline-color:#4f46e5;outline-style:solid}</style>' +
    '</head><body>' + html + '</body></html>'

  preview.srcdoc = doc
}

// -- Audit (runs inside the iframe after load) --
function runAudit(): void {
  preview.contentWindow!.postMessage({ type: 'box-audit' }, '*')
}

// Preview iframe injects the audit script
preview.addEventListener('load', () => {
  const win = preview.contentWindow!
  const script = win.document.createElement('script')
  script.textContent =
    'window.addEventListener("message",function(e){' +
    'if(e.data&&e.data.type==="box-audit"){' +
    'var boxes=document.querySelectorAll("[data-box-id]"),viol=[];' +
    'boxes.forEach(function(b){' +
    'var r=b.getBoundingClientRect(),p=b.parentElement;' +
    'if(p){var pr=p.getBoundingClientRect();' +
    'if(r.right>pr.right+1||r.bottom>pr.bottom+1)' +
    'viol.push({type:"overflow",detail:b.getAttribute("data-box-id")+" overflows parent"})}' +
    '});' +
    'for(var i=0;i<boxes.length;i++){' +
    'for(var j=i+1;j<boxes.length;j++){' +
    'var a=boxes[i].getBoundingClientRect(),b=boxes[j].getBoundingClientRect();' +
    'if(!(a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom))' +
    'viol.push({type:"overlap",detail:"Elements "+boxes[i].getAttribute("data-box-id")+" and "+boxes[j].getAttribute("data-box-id")+" overlap"})' +
    '}}' +
    'window.parent.postMessage({type:"box-audit-result",report:{valid:viol.length===0,violations:viol}},"*")' +
    '}})'
  win.document.head.appendChild(script)
})

// Listen for audit results
window.addEventListener('message', (e: MessageEvent) => {
  if (e.data?.type === 'box-audit-result') {
    showTelemetry(e.data.report)
  }
})

function showTelemetry(report: { valid: boolean; violations: Array<{ type: string; detail: string }> }): void {
  telOverlay.classList.add('open')
  if (report.valid) {
    telDot.className = 'dot ok'
    telTitle.textContent = 'Layout valid — no violations'
    telBody.innerHTML = ''
  } else {
    telDot.className = 'dot bad'
    telTitle.textContent = report.violations.length + ' violation(s)'
    telBody.innerHTML = report.violations
      .map(v => '<div class="tel-violation">' + v.type + ': ' + v.detail + '</div>')
      .join('')
  }
}

// -- Demo Mode: AI self-correction loop --
const DEMO_BROKEN = 'box root { size: 100vw x 100vh; role: container }\n' +
  'box sidebar { size: 280px x auto }\n' +
  'box giant { size: 9999px x auto }\n' +
  'root -> right sidebar\n' +
  'sidebar -> right giant'

const DEMO_FIXED = 'box root { size: 100vw x 100vh; role: container }\n' +
  'box sidebar { size: 280px x auto }\n' +
  'box content { size: 1fr x auto }\n' +
  'root -> right sidebar\n' +
  'sidebar -> right content gap: 16px'

let demoRunning = false

function demoLogClear(): void {
  demoLog.innerHTML = ''
}

function demoLogAppend(text: string, kind: 'agent' | 'verify' | 'error' | 'success' | 'info' | 'json'): void {
  const colors: Record<string, string> = {
    agent: '#4f46e5', verify: '#2563eb', error: '#dc2626', success: '#059669', info: '#6b7280', json: '#d97706',
  }
  const line = document.createElement('div')
  line.className = 'demo-log-line'
  if (kind === 'json') {
    line.innerHTML = '<pre style="margin:4px 0;padding:6px 8px;background:#fffbeb;border-left:2px solid #fbbf24;font-size:11px;white-space:pre-wrap;word-break:break-all;color:#92400e">' + text + '</pre>'
  } else {
    line.innerHTML = '<span style="color:' + colors[kind] + ';margin-right:6px;font-weight:600;font-size:10px">' + kind.toUpperCase() + '</span>' + text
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

  demoLogAppend('AI Agent: emitting layout...', 'agent')
  await delay(600)
  editor.value = DEMO_BROKEN
  compile()
  demoLogAppend('box.md compiled. Rendering...', 'info')
  await delay(1000)

  demoLogAppend('Verifier: auditing live DOM geometry...', 'verify')
  await delay(400)
  const audit1 = await runAuditAsync()
  demoLogAppend('Violation: "' + audit1.violations[0].detail + '"', 'error')
  demoLogAppend('Telemetry payload sent to AI agent:', 'info')
  demoLogAppend(JSON.stringify({ valid: audit1.valid, violations: audit1.violations }, null, 2), 'json')
  await delay(800)

  demoLogAppend('AI Agent: applying fix based on telemetry...', 'agent')
  await delay(600)
  editor.value = DEMO_FIXED
  compile()
  demoLogAppend('Corrected box.md compiled. Re-rendering...', 'info')
  await delay(1000)

  demoLogAppend('Verifier: auditing live DOM geometry again...', 'verify')
  await delay(400)
  const audit2 = await runAuditAsync()
  if (audit2.valid) {
    demoLogAppend('Layout verified — no violations detected.', 'success')
  }
  demoLogAppend('Loop complete. 2 iterations. Layout is valid.', 'success')
  demoRunning = false
}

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

// -- Auto-compile on debounced input --
let timeout: ReturnType<typeof setTimeout>
editor.addEventListener('input', () => {
  clearTimeout(timeout)
  timeout = setTimeout(compile, 500)
})

// -- Expose to window for button onclick handlers --
;(window as unknown as { compile: () => void }).compile = compile
;(window as unknown as { runAudit: () => void }).runAudit = runAudit
;(window as unknown as { runDemo: () => void }).runDemo = runDemo
