# Close the agent loop in the browser

## Goal

Make the greenfield self-correction loop (describe → compile → audit → fix →
re-verify) run **live in the hub with no node/headless dependency**, so editing
`box.md` shows violations on the live render and surfaces fix instructions
instantly.

## Context

Today the loop exists in two pieces that don't yet connect in-browser:

- `compileBox()` (`packages/core/src/compiler.ts`) runs in the browser — the
  hub's core panel already uses it on every keystroke.
- `auditLayout(document)` (`packages/telemetry/src/index.ts`) runs in the
  browser — the telemetry panel already runs it against the live DOM.
- `deriveSuggestions(violations)` (`packages/verify/src/suggestions.ts`) is a
  **pure** function mapping violations → fix instructions. It has no node or
  browser dependency, so it runs anywhere.

The headless path (`verifyLayout` / `renderAndAudit` in `packages/verify`,
which drives Playwright) stays for CI. This proposal is the *live* path that
complements it.

The hub (`apps/hub`) is the cockpit. The core panel is the natural place to
close the loop, or a new "agent" panel if that's cleaner — decision left to
implementation.

## Proposal

1. **Port `deriveSuggestions` to the browser.** It's already pure; it just
   needs to be importable. Verify it has no transitive node deps and add it to
   the hub's import surface (it's already exported from
   `packages/verify/src/index.ts`).

2. **Wire the live loop in a panel.** On every `compileBox` that produces a
   valid render:
   - render the HTML into the preview area (existing)
   - run `auditLayout` against the rendered DOM
   - if violations exist, run `deriveSuggestions` and render the fix
     instructions alongside the preview
   - highlight the offending elements on the live render (the telemetry report
     carries `id` + `boundingRect` — use them)

3. **Show loop state.** A small status: `valid ✓` or `N violations · M
   suggestions`, so the user sees the loop working.

## Invariants affected

- **§3.1 (IR is source of truth):** preserved — the loop consumes the IR's
  output, doesn't change it.
- **§3.5 (subsystems standalone):** preserved — the panel composes
  `core` + `telemetry` + `verify`'s pure suggestion function through their
  public surfaces. No cross-subsystem internals.

## Build-out phase

Phase 1 of `VISION.md` §6.

## Proof / acceptance

- In the hub, editing `box.md` to introduce an overflow shows the violation
  on the live render **and** a fix instruction, with no page reload and no
  node process.
- Fixing the source clears the violation on the next keystroke.
- `pnpm --filter @box-system/hub typecheck` passes.
- The headless `verifyLayout` path is unchanged (no regressions to CI).
