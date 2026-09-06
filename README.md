# Valoric — box-system

**A generative web builder that describes layout as relational intent, compiles it through a typed interlingua, and verifies its own output against the live page.**

---

## What is this?

Valoric is a system where you describe *what* UI elements are and *how they relate* — and the system compiles that description into real, responsive HTML/CSS. Then it reads the rendered page back and **proves** the layout satisfies your constraints. When it doesn't, an agent fixes it automatically.

You write:

```
sidebar -> right main gap: 16px
where sidebar never overflow
```

Instead of:

```html
<div class="flex">
  <aside class="w-[280px] shrink-0">...</aside>
  <main class="flex-1 ml-4">...</main>
</div>
```

The compiler derives the geometry from intent. The auditor reads the actual rendered DOM. An agent closes the loop: generate → verify → fix → re-verify, until the page is correct.

## What does it accomplish?

1. **Layout as relational intent, not pixel-pushing.** You declare boxes and their spatial relationships (`->`, `>>`, `=>`). The compiler derives geometry. A 50-line Tailwind component becomes 5-8 lines of `box.md`.

2. **A typed interlingua (IR) as the single source of truth.** The `LayoutIR` is platform-agnostic — no CSS, no framework data. Every subsystem consumes or produces the IR, so you can add output targets (Tailwind, vanilla CSS, UnoCSS, Tachyons, React style objects) without rewriting the compiler.

3. **Self-verifying output.** A live-DOM auditor (`auditLayout`) reads rendered geometry and reports violations. The system can **prove** its own output satisfies constraints like `where sidebar never overflow` by reading the actual page — not hoping the markup is correct.

4. **Agentic self-correction.** An agent tool (`verify_layout`) closes the loop: generate → audit → get fix instructions → edit → re-verify. The page corrects itself until valid.

5. **Brownfield ingestion.** Point the system at any git repo. It walks the file tree, categorizes it, and folds it into the same IR — producing a responsive structure map of an existing codebase.

6. **One product, many standalone subsystems.** The compiler, the fold, the auditor, the verify loop, and the vite plugin are all independent packages that communicate only through the IR. Add a subsystem without touching the others.

## The interactive loops

**Greenfield** — describe → compile → render → audit → suggest fixes → edit → re-compile. The agent closes this loop automatically.

**Brownfield** → repo URL → walk tree → fold into IR → emit responsive structure map. The emitted page is itself auditable and fixable.

## Packages

| Package | Role |
|---------|------|
| `packages/core` | Compiler: `box.md` → IR → functor → HTML+CSS. Five functors (CSS, Tailwind, UnoCSS, Tachyons, StyleObject). |
| `packages/ingest` | Brownfield pipeline: repo → tree → fold → IR. |
| `packages/telemetry` | Live-DOM auditor: reads rendered geometry, reports violations. |
| `packages/verify` | Headless verify + agent self-correction tool (`verify_layout`). |
| `packages/vite` | `box()` plugin (compiles `.box` files) + verification overlay. |
| `apps/hub` | The cockpit — dogfoods the engine, mounts a live panel per subsystem. |

## Run it

```bash
pnpm install

# everything: hub + all packages in watch mode
# → http://localhost:4321
pnpm dev

# just the hub (packages must already be built)
pnpm dev:hub

# just the packages (no hub)
pnpm dev:packages
```

> `pnpm dev` runs all five packages in watch mode alongside the hub. Each package
> is color-coded in output. Edit any package source → it recompiles silently.

## Deploy

The hub (`apps/hub`) is the deploy target. It builds to a static SPA via Vercel. Run `pnpm --filter @box-system/hub build` and deploy `apps/hub/dist`.

## Docs

- **`VISION.md`** — the constitution. What this product is, the invariants, the architecture, and the build-out sequence.
- **`openspec/AGENTS.md`** — how changes get proposed and made.
- **`examples.md`** — five complete `box.md` documents.
- **`skills.md`** — the `box.md` language reference.
