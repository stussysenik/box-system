export type SubsystemKind = 'live' | 'node'

export interface Subsystem {
  readonly id: string
  readonly title: string
  readonly tagline: string
  readonly kind: SubsystemKind
  readonly step?: 'resolve' | 'walk' | 'fold' | 'emit' | 'verify' | 'overlay'
  mount(el: HTMLElement): void
}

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
    kind: 'live',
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
