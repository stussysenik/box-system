// ============================================================
// BOX SYSTEM — Vite Plugin panel
//
// LIVE mount of the dev overlay: the real mountVerificationOverlay
// from @box-system/vite toggles green/red geometry outlines over
// the hub's own box-engine nodes. The plugin config and functor
// swap are shown as reference.
// ============================================================

import type { Panel } from './landing.js'

export const mountVite: Panel = (el) => {
  el.innerHTML = `
    <div class="panel">
      <h1>Vite Plugin</h1>
      <p class="lead"><code>box()</code> — .box imports, HMR, build-time validation, and the dev overlay. One plugin, both doorways (greenfield + brownfield).</p>

      <div class="card">
        <h2>Try the overlay <span class="badge live"><span class="d"></span>live</span></h2>
        <p>Toggle to mount the real verification overlay over this very page — green outlines = clean, red = violation (overflow / overlap / clip). It audits the live DOM, so it reflects what actually renders.</p>
        <div class="row" style="margin-top:10px">
          <button class="btn" id="vite-toggle">▶ mount overlay</button>
          <span class="spacer"></span>
          <span id="vite-state" class="muted small">overlay idle</span>
        </div>
      </div>

      <div class="grid cols-2">
        <div class="card">
          <h2>Plugin config</h2>
          <pre>import { box } from '@box-system/vite'

export default defineConfig({
  plugins: [box({
    functor: CSSFunctor,   // or Tailwind / UnoCSS / Tachyons
    strict: true,          // fail build on layout errors
    overlay: true,         // inject verification overlay in dev
    extension: '.box',     // file extension to treat as box.md
    pollMs: 500,           // overlay re-audit interval
  })],
})</pre>
        </div>

        <div class="card">
          <h2>Swap functors, same pipeline</h2>
          <p>The IR never changes — pick a functor to target a CSS library:</p>
          <div class="kv" style="margin-top:8px">
            <dt>CSSFunctor</dt><dd>vanilla CSS</dd>
            <dt>TailwindFunctor</dt><dd>Tailwind utility classes</dd>
            <dt>UnoCSSFunctor</dt><dd>UnoCSS utilities</dd>
            <dt>TachyonsFunctor</dt><dd>Tachyons classes</dd>
            <dt>StyleObjectFunctor</dt><dd>React style objects</dd>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>How it works</h2>
        <p>The plugin compiles every <code>.box</code> import into <code>{ html, css, ir, warnings, valid }</code>. In dev, <code>transformIndexHtml</code> injects the overlay into <em>every</em> page — so it works on greenfield .box pages AND any existing (brownfield) page with <code>data-box-id</code> nodes.</p>
      </div>
    </div>
  `

  // Live overlay toggle — imports the real overlay and mounts it.
  const toggle = el.querySelector<HTMLButtonElement>('#vite-toggle')!
  const state = el.querySelector<HTMLElement>('#vite-state')!
  let disposer: (() => void) | null = null

  toggle.onclick = async () => {
    if (disposer) {
      disposer(); disposer = null
      toggle.textContent = '▶ mount overlay'
      state.textContent = 'overlay idle'
      return
    }
    const { mountVerificationOverlay } = await import('@box-system/vite/overlay')
    disposer = mountVerificationOverlay({ pollMs: 500 })
    toggle.textContent = '■ stop overlay'
    state.textContent = 'overlay auditing live DOM (500ms)'
  }
}
