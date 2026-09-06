import { subsystems } from '../registry.js'

export type Panel = (el: HTMLElement) => void

const PIPELINE = [
  { step: 'resolve', label: 'git repo → local cache', note: 'idempotent, shallow' },
  { step: 'walk', label: 'local dir → categorized tree', note: 'pure, deterministic' },
  { step: 'fold', label: 'tree → LayoutIR', note: 'the expandable seam' },
  { step: 'emit', label: 'IR → responsive HTML + CSS', note: 'functor = target lib' },
  { step: 'verify', label: 'live DOM → telemetry report', note: 'overflow / overlap' },
  { step: 'overlay', label: 'green/red geometry over the page', note: 'dev-time surface' },
] as const

export const mountLanding: Panel = (el) => {
  const liveCount = subsystems.filter(s => s.kind === 'live').length

  el.innerHTML = `
    <div class="panel">
      <h1>Valoric — unified subsystem plane</h1>
      <p class="lead">
        One product, every subsystem standalone + idempotent.
        ${liveCount} of ${subsystems.length} subsystems run live in this page;
        the rest are one terminal command away.
      </p>

      <div class="card">
        <h2>The pipeline</h2>
        <div class="kv">
          ${PIPELINE.map(p => `<dt>${p.step}</dt><dd>${p.label} <span class="muted small">— ${p.note}</span></dd>`).join('')}
        </div>
      </div>

      <div class="grid cols-3" style="margin-bottom:16px">
        <div class="stat"><div class="num">${subsystems.length}</div><div class="lbl">Subsystems</div></div>
        <div class="stat"><div class="num">${liveCount}</div><div class="lbl">Live in-browser</div></div>
        <div class="stat"><div class="num">${PIPELINE.length}</div><div class="lbl">Pipeline stages</div></div>
      </div>

      <div class="landing">
        ${subsystems.map(s => `
          <div class="tile" data-open="${s.id}">
            <h3>${s.title}
              <span class="badge ${s.kind}"><span class="d"></span>${s.kind === 'live' ? 'live' : 'node'}</span>
            </h3>
            <p>${s.tagline}</p>
            <div class="tags">
              ${s.step ? `<span class="badge">step: ${s.step}</span>` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `

  for (const tile of el.querySelectorAll<HTMLElement>('[data-open]')) {
    tile.onclick = () => {
      const id = tile.dataset.open!
      const btn = document.querySelector<HTMLButtonElement>(`.hub-nav button[data-id="${id}"]`)
      btn?.click()
    }
  }
}
