# Make the hub the deployed landing page

## Goal

Get a **live, public URL** where every subsystem is verifiable without reading
code. Make the hub (`apps/hub`) that deploy target and point Vercel at it.

## Context

Verified state of the two deploy candidates:

- **playground** (`playground/`, the current `vercel.json` target): cannot build.
  `@analogjs/platform` is not installed and the `analog` binary is missing
  (`pnpm --filter @box-system/playground build` → `spawn ENOENT`). It also runs
  a forked, self-contained compiler (`box-compiler.service.ts`) that is not the
  real engine — so even when it built, it was showcasing a toy, not the product.
- **hub** (`apps/hub/`): the consolidated cockpit that dogfoods the engine, has
  a panel for all 5 subsystems, and is the thing you actually want people to
  land on. It cannot build for production *yet* — blocked entirely by the
  ingest node/browser boundary (see `openspec/ingest-browser-boundary.md`).

The hub is the right target. The fix is: unblock the hub build, then point
Vercel at it.

## Proposal

**Prerequisite:** `openspec/ingest-browser-boundary.md` must land first (the hub
build fails without it).

1. **Verify the hub builds for production:**
   `pnpm --filter @box-system/hub build` → must succeed and emit `apps/hub/dist`.

2. **Point Vercel at the hub** by updating `vercel.json`:
   ```json
   {
     "framework": "vite",
     "buildCommand": "pnpm --filter @box-system/hub build",
     "outputDirectory": "apps/hub/dist",
     "installCommand": "pnpm install --frozen-lockfile"
   }
   ```
   (Replaces the current playground-oriented config.)

3. **Confirm the hub is a static SPA** suitable for Vite's default output:
   - `apps/hub/index.html` loads `/src/main.ts` as a module (already true).
   - No server-side logic; all panels run client-side. The node-only parts
     (git resolve, headless verify) are shown as CLI reference, not executed —
     which is the honest story (see `VISION.md` §4).

4. **Deploy and verify the live URL** responds and renders:
   - `index.html` returns 200 with the hub shell.
   - The compiled `hub.box` layout is present (the dogfood shell).
   - Each nav panel mounts without console errors.

5. **Add a minimal deployment note** to `README.md` (the "Run it" section) so the
   live URL and the deploy target are documented in one place.

## Invariants affected

- **§3.5 (subsystems standalone):** preserved — the hub composes subsystems
  through their public surfaces; deploying it doesn't couple them.
- None of the five constitution invariants are touched; this is purely the
  deploy surface.

## Build-out phase

**Phase 0 (prerequisite).** The public, verifiable URL.

## Proof / acceptance

- `pnpm --filter @box-system/hub build` succeeds.
- A Vercel deploy (preview or production) returns 200 and renders the hub shell
  with all 5 subsystem nav items.
- The landing panel's pipeline diagram and subsystem tiles render.
- The telemetry panel can run `auditLayout(document)` against the live deployed
  page and report valid/violations (real proof the engine audits itself).
- The live URL is recorded in `README.md`.
