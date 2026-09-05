// ============================================================
// BOX SYSTEM — Subsystem registry
//
// The single source of truth for every subsystem surfaced in
// the hub. Each entry declares HOW it can be tested here:
//   - live   → browser-safe API, runs in-panel right now
//   - node   → needs the CLI / a node runtime; panel shows the
//              exact command + a reference walkthrough
// `mount(el)` renders that subsystem's panel into `el`.
// ============================================================

export type SubsystemKind = 'live' | 'node'

export interface Subsystem {
  readonly id: string
  readonly title: string
  /** One-line purpose, shown on the landing tile. */
  readonly tagline: string
  /** What you can actually DO with it in the hub. */
  readonly kind: SubsystemKind
  /** The pipeline step this subsystem owns, if any. */
  readonly step?: 'resolve' | 'walk' | 'fold' | 'emit' | 'verify' | 'overlay'
  /** Renders the full panel into the given stage element. */
  mount(el: HTMLElement): void
}

// Mount functions are imported from per-subsystem panel modules.
// Imported lazily-ish: kept here so the registry is the one import
// surface (keeps main.ts trivial).
import { mountCore } from './panels/core.js'
import { mountIngest } from './panels/ingest.js'
import { mountTelemetry } from './panels/telemetry.js'
import { mountVerify } from './panels/verify.js'
import { mountVite } from './panels/vite.js'

export type { Panel } from './panels/landing.js'

export const subsystems: ReadonlyArray<Subsystem> = [
  {
    id: 'core',
    title: 'Core Compiler',
    tagline: 'box.md → AST → IR → HTML + CSS. The engine itself.',
    kind: 'live',
    step: 'emit',
    mount: mountCore,
  },
  {
    id: 'ingest',
    title: 'Brownfield Ingest',
    tagline: 'Any git repo → categorized tree → IR → structure map.',
    kind: 'live', // categorize + fold are pure and run in-browser
    step: 'fold',
    mount: mountIngest,
  },
  {
    id: 'telemetry',
    title: 'Telemetry Auditor',
    tagline: 'Reads live DOM geometry; flags overflow / overlap.',
    kind: 'live',
    step: 'verify',
    mount: mountTelemetry,
  },
  {
    id: 'verify',
    title: 'Verify Loop',
    tagline: 'Live audit + fix suggestions; headless loop for CI.',
    kind: 'live',
    step: 'verify',
    mount: mountVerify,
  },
  {
    id: 'vite',
    title: 'Vite Plugin',
    tagline: '.box imports, HMR, build-time validation, dev overlay.',
    kind: 'live',
    step: 'overlay',
    mount: mountVite,
  },
]
