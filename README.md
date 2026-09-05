# Valoric — box-system

A generative web builder that describes layout as **relational intent**,
compiles it through a **typed interlingua (IR)**, and **verifies its own
output** against the live page.

You write `sidebar -> right main gap: 16px`, not `display: flex`. The compiler
derives the geometry. The auditor reads the rendered DOM. An agent closes the
loop: generate → verify → fix → re-verify, until the page is correct.

## Read this first

- **`VISION.md`** — the constitution. What this product is, the invariants
  that never change, the interactive loops, the architecture, the build-out
  sequence, and the settled decisions (TS stays; IR is the language boundary;
  Lean4 at the proof seam). When in doubt, that document wins.
- **`openspec/AGENTS.md`** — how changes get proposed and made here.
- **`examples.md`** — five complete `box.md` documents.
- **`skills.md`** — the `box.md` language reference (the "system prompt").

## What's in the box

| Package | Role | Seam |
|---------|------|------|
| `packages/core` | Compiler: box.md → IR → functor → HTML+CSS. Five functors (CSS, Tailwind, UnoCSS, Tachyons, StyleObject). | the IR |
| `packages/ingest` | Brownfield pipeline: repo → tree → **fold** (pure: RepoTree → IR). | the fold |
| `packages/telemetry` | Live-DOM auditor: reads rendered geometry, reports violations. | the audit |
| `packages/verify` | Headless verify + agent self-correction tool (`verify_layout`). | the agent loop |
| `packages/vite` | `box()` plugin (compiles `.box` files) + verification overlay. | the build surface |
| `apps/hub` | The cockpit — dogfoods the engine, mounts a live panel per subsystem. | the cockpit |
| `playground` | Analog.js showcase app. | — |

All subsystems are **standalone and idempotent**; they communicate only through
the IR. That's what makes "many subsystems under one product" viable. See
`VISION.md` §3, §5.

## Run it

```bash
pnpm install
pnpm dev:hub        # the hub at http://localhost:4321
pnpm dev:all        # every package in watch mode
```

## Deploy

The hub (`apps/hub`) is the deploy target. `vercel.json` points Vercel at it:
`pnpm --filter @box-system/hub build` emits `apps/hub/dist` as a static SPA.

The hub is the single public surface — it dogfoods the engine and mounts a live
panel for each subsystem. See `openspec/hub-is-the-landing-page.md`.

The hub's own shell is `apps/hub/src/hub.box`, compiled by the `box()` plugin —
it dogfoods the engine it's testing.

## The interactive loops

- **Greenfield:** `compileBox` → render → `auditLayout` → `deriveSuggestions`
  → edit → re-compile. The agent closes it via `createAgentTool()`.
- **Brownfield:** `resolveRepo` → `walkRepo` → `fold` → emit a responsive
  structure map.

See `VISION.md` §4 for the full diagrams.
