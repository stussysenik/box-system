# VALORIC — North Star & Constitution

> This document is the **load-bearing contract** for the project. It exists so
> the product is decided by architecture, not by how anyone feels on a given
> morning. When in doubt, this document wins. Propose edits to it deliberately
> (see `openspec/`), don't drift it by accident.

---

## 1. North Star

**Valoric is a generative web builder that describes layout as relational
intent, compiles it through a typed interlingua, and can verify its own
output against the live page.**

You describe *what* boxes are and *how they relate* (`sidebar -> right main`).
The compiler derives the geometry. The auditor reads the rendered DOM and
proves the invariants hold. An agent closes the loop: generate → verify → fix
→ re-verify, until the page is correct.

---

## 2. What This Is (and Is Not)

**It is:** a layout compiler with a categorical data model, a pure
brownfield-to-IR fold, a live-DOM telemetry auditor, and an agentic
self-correction loop — one product, many standalone subsystems, one interlingua.

**It is not:** a Tailwind div-soup generator. That is the incumbent (v0, Bolt,
Lovable). They emit markup and hope it lays out. Valoric emits *intent* through
a typed IR (`LayoutIR`) and can **prove** the result satisfies its own
constraints (`where sidebar never overflow`) by reading the actual rendered
geometry. That verifiability is the moat.

---

## 3. Constitution — Invariants That Must Never Change

These are load-bearing. Breaking any of them breaks the product thesis. They
are grounded in the code, not aspiration.

| # | Invariant | Where it lives | Why it's load-bearing |
|---|-----------|----------------|----------------------|
| 1 | **`LayoutIR` is the single source of truth.** Platform-agnostic layout tree. No CSS, no framework data in it. | `packages/core/src/ir.ts` — `LayoutIR`, `LayoutNode` | Every subsystem consumes or produces the IR. If the IR leaks framework specifics, the functor seam breaks and "compile once, emit anywhere" dies. |
| 2 | **Morphism composition is associative.** `compose(compose(f,g),h) === compose(f,compose(g,h))`. | `packages/core/src/types.ts` — the `Morphism` doc comment | This is what guarantees layout correctness regardless of nesting depth. It's a *mathematical* invariant, not a style preference. It's also the bridge to the Lean4 proof kernel. |
| 3 | **The fold is pure and idempotent.** Same `RepoTree` → byte-identical `LayoutIR × CategoryMap`, every time. | `packages/ingest/src/fold.ts` — `fold()` | Makes the brownfield pipeline reproducible and cacheable. Impurity here makes every downstream subsystem non-deterministic. |
| 4 | **One interlingua, many functors.** Add a CSS target = write one `OutputFunctor<RenderOutput>`. The pipeline and IR never change. | `packages/core/src/ir.ts` — `OutputFunctor`; `packages/core/src/index.ts` exports 5 functors | This is how the product scales to N output targets without rewriting the compiler. |
| 5 | **Subsystems are standalone and communicate only through the IR** (or IR-shaped JSON). No subsystem imports another's internals. | the `packages/*` boundary; the hub aliasing in `apps/hub/vite.config.ts` | This is what makes "many subsystems under one product" viable. Coupling them turns the monorepo into a ball of mud. |

---

## 4. The Interactive Product Loops

What you can **do** right now, today, with the running system. Two loops.

### Loop A — Greenfield (describe → compile → verify → fix)

```
  box.md text
     │
     ▼
  compileBox()            ← packages/core   (parse → IR → functor → HTML+CSS)
     │
     ▼
  render in browser       ← the live page
     │
     ▼
  auditLayout(document)   ← packages/telemetry   (reads LIVE DOM geometry)
     │
     ▼
  violations? ──yes──► deriveSuggestions()   ← packages/verify   (violation → fix instruction)
     │                      │
     │                      ▼
     │                 edit box.md, re-compile
     │
     no
     ▼
  valid ✓
```

The **agent** closes this loop automatically via `createAgentTool()` (`verify_layout`
function-calling tool): generate → verify → the tool returns violations +
actionable instructions → agent edits → re-verify → until `valid === true`.
See `packages/verify/src/agent-tool.ts`.

### Loop B — Brownfield (repo → tree → IR → emit)

```
  git repo URL / local path
     │
     ▼
  resolveRepo()           ← packages/ingest   (idempotent cache key = HEAD sha)
     │
     ▼
  walkRepo()              ← packages/ingest   (categorized file tree, FileCategory)
     │
     ▼
  fold()                  ← packages/ingest   (PURE: RepoTree → LayoutIR × CategoryMap)
     │
     ▼
  functor.emit(IR)        ← packages/core     (responsive structure map HTML)
```

The **fold** is the expandable seam (see §6.3). Today it folds *structure*;
tomorrow it folds the repo's actual CSS, component graph, and git history — the
IR contract never changes.

### The cockpit

The **hub** (`apps/hub`) is where you access, test, and develop every
subsystem. It **dogfoods the engine**: its own shell is `hub.box`, compiled by
the `box()` vite plugin. Each interactive panel is one of the loops above.
`apps/hub/vite.config.ts` aliases every `@box-system/*` to source, so edits to
any subsystem show up live.

---

## 5. Architecture — The Seam Map

```
                    ┌─────────────────────────────────────────────┐
                    │                 LayoutIR                     │
                    │   (the interlingua — ir.ts / types.ts)       │
                    └──────▲───────────▲───────────▲──────────┬────┘
                           │           │           │          │
              ┌────────────┘     ┌─────┘     ┌─────┘          │
              │                  │           │                │
        ┌─────┴─────┐    ┌──────┴────┐  ┌───┴──────┐   ┌─────┴──────┐
        │   core    │    │  ingest   │  │ telemetry│   │   verify   │
        │ compileBox│    │fold()     │  │auditLayout│   │verifyLayout│
        │ functors  │    │categorize │  │serialize │   │agent tool  │
        └───────────┘    └───────────┘  └──────────┘   └────────────┘
              ▲                                              │
              │           ┌──────────────┐                   │
              └───────────┤  vite plugin │◄──────────────────┘
                          │ box() +      │
                          │ overlay      │
                          └──────┬───────┘
                                 │
                          ┌──────┴───────┐
                          │  hub (apps)  │
                          │ dogfoods all │
                          └──────────────┘
```

**Why many subsystems under one product is viable:** the IR is the contract.
Each subsystem owns one seam and exposes one surface. None of them call each
other's internals — they meet in the IR. That's what lets you expand the
product by *adding* subsystems (and functors, and fold passes) without
rewriting the ones that exist.

---

## 6. Build-Out Sequence

Ordered so that **each phase ships a complete, usable, demonstrable slice**.
No phase is a "foundation layer" you can't see work. Each one earns the next.

### Phase 0 — Foundation & deployability

**Foundation (shipped):** the compiler, five functors, the pure fold, the
telemetry auditor, the verify agent loop, the vite plugin + overlay, and the
dogfood hub. All of it runs.

**Deployability (closed this session):** the two blockers are resolved:
1. Ingest has a browser-only entry (`packages/ingest/src/browser.ts`) so the hub
   build no longer dies on node builtins. The hub builds for production.
2. The broken playground (forked compiler, uninstalled `@analogjs` deps) is
   retired. `vercel.json` points at the hub, which is the deploy target and the
   single public surface.

Phase 0 is *done*: the hub builds, deploys, and renders all five subsystems.
The foundation is now a product, not just a local demo.

### Phase 1 — Close the agent loop *in the browser* **(shipped)**

**What:** the in-browser pieces are wired into the interactive product loop.
`compileBox` (browser) + `auditLayout` (browser) + `deriveSuggestions` (pure,
portable) → type box.md, see violations highlighted on the live render, get fix
instructions, apply, re-audit. The headless `verifyLayout`/`renderAndAudit`
stays for CI; the live path is for the interactive product.

**Where:** the core panel runs the loop on every keystroke (render → audit →
suggest → highlight). The verify panel runs `auditLayout(document)` +
`deriveSuggestions` live against the page DOM. Both need no node process.

**Unlocks:** Phase 2 (real repos), because the audit-and-fix loop is reusable
for emitted brownfield pages.

### Phase 2 — Brownfield emit becomes real

**What:** wire the ingest panel to a real repo. `resolveRepo` an actual git URL,
`walkRepo` it, `fold` it, emit a responsive structure map, open it in the
browser. The emitted page is itself a `.box`-driven layout you can audit and
refine with Loop A.

**Why now:** proves the brownfield loop is real, not a fixture. The fold
currently runs on a `sampleTree()`; this makes it run on *your* repo.

**Unlocks:** Phase 3 (the fold expands).

### Phase 3 — The fold expands (prove the expandability thesis)

**What:** the fold already maps *structure* → IR. Add a second fold pass that
reads the repo's actual layout signals — its CSS, its component graph, its git
history — and folds *those* into the same `LayoutIR`. The IR contract (§3.1)
is what lets you do this without touching `core`, `telemetry`, `verify`, or the
functors.

**Why now:** this is the thesis of the fold seam. Proving it now — with a
second, real fold pass — is what separates "expandable by design" from
"expandable in theory."

**Unlocks:** Phase 4 (the proof kernel), because a richer IR is a more
interesting thing to prove properties about.

### Phase 4 — Proof kernel (Lean4)

**What:** the constraints (`where sidebar never overflow`) are currently
checked at runtime by the telemetry auditor. The long-horizon move: prove them
in Lean4. The bridge is the IR + the associativity invariant (§3.2): Lean4
proves properties *about the IR*, TypeScript executes them. `Constraint`
(`packages/core/src/types.ts`) is the serialized predicate that crosses the
boundary.

**Lean4 is not a runtime.** It's the proof layer. TS still compiles, emits,
and audits. Lean4 proves the auditor's predicates are satisfiable for a given
IR. The two meet in the IR — the same language boundary that lets subsystems
be written in different languages (§7).

**Why here, why not now:** the proof kernel is only worth building once the IR
is stable (Phase 0 ✅) and the fold is proven expandable (Phase 3). Building it
earlier means proving properties of an IR that's still moving.

### Phase 5 — Multi-target + "describe once, render anywhere"

**What:** complete the functor set — `StyleObjectFunctor` → React export, an
SCSS functor, and any target a user actually asks for. The promise of the IR
(§3.4) is "compile once, emit anywhere." This is where that promise is kept.

**Why last:** functors are cheap (one function each) and should be driven by
real demand, not speculation. Build them when a user says "I need this in
React" — the seam is already there.

---

## 7. Settled Decisions

These are **decided**, not open for re-litigation when motivation fluctuates.
Each has a reason anchored in the architecture.

### 7.1 TypeScript stays

The product's value is the integration surface: the browser DOM, the Vite
plugin, the Playwright-driven verify loop, the live audit. That surface is
TypeScript's domain. The functional core (the part that *would* be elegant in
Scala) is small, pure, and **already working**. Rewriting it is rewriting the
least-valuable, already-solved part. No rewrite.

### 7.2 The IR is the language boundary

Anything that produces or consumes `LayoutIR` (JSON-shaped) can be written in
any language. This is the structural fact that makes the rest of this section
true. The IR is the contract; languages are implementations of one side of it.

### 7.3 Scala — not now, not a rewrite

If Scala enters, it enters at a **pure-computation seam** where JVM performance
on large data actually matters — e.g. folding a 100k-file repo, or a batch
ingest pipeline — and it talks to the rest of the product through IR JSON
(§7.2). It does not rewrite `core`, `telemetry`, or the browser surface. The
decision is deferred until there's a *measured* reason (a repo big enough that
the fold's runtime matters). Architecture leaves the door open; economics keeps
it closed for now.

### 7.4 Lean4 — at the proof seam (Phase 4)

Lean4 proves properties about the IR. It does not run the product. The bridge
is the IR + `Constraint` type (§3.2, §6.4). This is the same "meet in the IR"
principle as §7.2.

### 7.5 Subsystems stay standalone + idempotent

Never couple subsystems directly. They communicate only through the IR. This is
invariant §5 and the reason the product can grow without collapsing.

---

## 8. Horizon

The moat is **verifiable generative layout**: a system that can *prove* its
output satisfies its own constraints by reading the live page, and correct
itself when it doesn't. Nobody else in the generative-UI space does this — they
emit markup and hope. Valoric emits intent through a typed IR, audits the real
geometry, and closes the loop with an agent.

The path to that moat is the IR (done), the fold (done, expanding), the verify
loop (done), the proof kernel (Phase 4), and the multi-target promise (Phase
5). Each phase ships something usable. None of them require a rewrite.

---

*Constitution version 1.0 — anchored in the shipped code of all five
subsystems, the hub, and the IR in `packages/core/src/ir.ts`.*
