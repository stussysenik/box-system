# Reconcile the playground's forked compiler

## Goal

Eliminate the **second source of truth** before it drifts. The playground has a
self-contained compiler that is not `@box-system/core`; the constitution says
the IR is the single source of truth. Decide its fate deliberately.

## Context

`playground/src/app/services/box-compiler.service.ts` is a complete, separate
compiler. Its own header says it is "intentionally self-contained (not
@box-system/core)" and needs "the fill/radius visual extensions and the
grid-area layout model."

Verified problems:
1. **Two ASTs, two layout models.** The product now has `core`'s IR
   (`LayoutIR`, grid-auto-flow) *and* the playground's grid-area AST. They
   compile overlapping but different feature sets. VISION.md §3.1 (IR is the
   single source of truth) and §3.4 (one interlingua, many functors) are both
   violated by construction.
2. **The playground doesn't build.** `@analogjs/platform` is not installed;
   the `analog` binary is missing. It is the current `vercel.json` target, so
   the deploy surface is broken *and* it showcases a toy compiler, not the
   product.
3. **Two compilers will diverge.** Any feature added to `core` (new functor,
   constraint, breakpoint behavior) must be duplicated here or the showcase
   silently shows stale behavior. This is the definition of drift.

The playground's *showcase content* (example docs, the pipeline visualization,
the functor comparison) is good. Its *compiler* is the problem.

## Proposal — two options (pick one)

### Option A (recommended): retire the playground, keep the content

The hub (`apps/hub`) is now the consolidated cockpit and the deploy target
(`openspec/hub-is-the-landing-page.md`). It already covers everything the
showcase would demonstrate — with the *real* engine. The playground is
redundant and broken.

- Delete `playground/` (or archive it to a branch).
- If any showcase content isn't represented in the hub, port *that content*
  (copy, examples) into the hub — compiled by the real `core`, not a fork.
- Remove the playground from `vercel.json` (already superseded by the hub
  proposal) and from the root workspace scripts if they reference it.

### Option B: make the playground consume core

Keep the Analog app, but replace `box-compiler.service.ts` with `@box-system/core`
(`compileBox` + the real functors). The showcase would then demonstrate the real
engine.

- This requires the hub build to work first (prerequisite) plus getting
  `@analogjs/platform` installed and the Analog build working.
- The playground's "fill/radius" and grid-area features would need to be
  *upstreamed into core* (added to the IR + a functor) or dropped — they cannot
  live in a separate compiler.
- More work, and the hub already covers the same ground.

**Recommendation: Option A.** The hub is the cockpit; a second showcase app
running a second compiler is exactly the duplication the constitution forbids.

## Invariants affected

- **§3.1 (IR is single source of truth):** *restored.* Removing the second
  compiler returns the product to one IR.
- **§3.4 (one interlingua, many functors):** preserved.
- **§3.5 (subsystems standalone):** preserved.

## Build-out phase

Phase 0/1 cleanup — do it when the hub is the confirmed deploy target, so there
is never a moment with two deploy targets or two compilers.

## Proof / acceptance

- `grep -rln "box-compiler\|grid-area\|Morphism" playground/` either doesn't
  exist (Option A) or the file imports from `@box-system/core` (Option B).
- Only one compiler exists in the workspace: `packages/core`.
- The hub builds and deploys as the single public surface.
- `pnpm -r build` succeeds with one fewer broken target.
