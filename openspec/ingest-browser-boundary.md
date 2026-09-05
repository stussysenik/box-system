# Ingest: enforce the node/browser boundary

## Goal

Stop the hub's production build from failing on ingest's node-only imports, by
giving ingest a **browser-safe entry point** that contains only the pure parts
the hub actually uses.

## Context

`pnpm --filter @box-system/hub build` fails:

```
packages/ingest/src/git.ts (13:9): "promisify" is not exported by
"__vite-browser-external", imported by "packages/ingest/src/git.ts".
```

Root cause, verified by reading the code:
- The hub's ingest panel (`apps/hub/src/panels/ingest.ts`) imports only
  `categorizeFile`, `fold`, and the types `RepoTree`, `TreeEntry` — all pure,
  browser-safe.
- But it imports them from `@box-system/ingest`, whose `index.ts`
  (`packages/ingest/src/index.ts`) re-exports `resolveRepo`/`clearCache` from
  `git.js` at the top level.
- `git.ts` (`packages/ingest/src/git.ts`) imports `node:child_process`,
  `node:util`, `node:crypto` at the top level — which Vite's browser bundler
  cannot resolve.

The registry already encodes a `live` vs `node` split (`kind: 'live' | 'node'`
in `apps/hub/src/registry.ts`). This proposal **enforces that split at the
package boundary** instead of leaving it as a comment.

The ingest package already has the right internal structure: `fold.ts` and
`categorize.ts` are pure; `git.ts`, `walker.ts`, `emit.ts` are node-only. The
only problem is that `index.ts` re-exports everything.

## Proposal

1. **Add a browser-safe entry** `packages/ingest/src/browser.ts` that
   re-exports ONLY the browser-safe surface:
   ```ts
   export { fold } from './fold.js'
   export { categorizeFile } from './categorize.js'
   export type { RepoTree, TreeEntry, FoldResult, FileCategory } from './types.js'
   ```
   It must NOT import (transitively or directly) `git.js`, `walker.js`, or
   `emit.js`.

2. **Add a subpath export** to `packages/ingest/package.json`:
   ```json
   "exports": {
     ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
     "./browser": { "types": "./dist/browser.d.ts", "import": "./dist/browser.js" }
   }
   ```
   The existing `.` entry (full pipeline, for the `box-ingest` CLI) is
   unchanged.

3. **Add a vite alias** in `apps/hub/vite.config.ts` so the dev server resolves
   the browser subpath to source:
   ```ts
   { find: '@box-system/ingest/browser',
     replacement: resolve(root, 'packages/ingest/src/browser.ts') },
   ```

4. **Update the hub's ingest panel** import:
   ```ts
   import { categorizeFile, fold } from '@box-system/ingest/browser'
   import type { RepoTree, TreeEntry } from '@box-system/ingest/browser'
   ```

5. **Ensure tsup builds the browser entry.** Ingest's `tsup.config.ts` currently
   sets `entry: ['src/index.ts']`. Add `src/browser.ts` so it emits
   `dist/browser.js` + `dist/browser.d.ts`:
   ```ts
   entry: ['src/index.ts', 'src/browser.ts'],
   ```

## Invariants affected

- **§3.5 (subsystems standalone):** *strengthened.* The node/browser split
  becomes an enforced package boundary, not a convention.
- **§3.3 (fold pure/idempotency):** preserved — `fold` and `categorize` are
  untouched, just re-exported from a cleaner entry.
- **§3.1 (IR is source of truth):** preserved.

## Build-out phase

**Phase 0 (prerequisite).** Nothing deploys until this is done.

## Proof / acceptance

- `pnpm --filter @box-system/hub build` succeeds (was failing).
- The hub ingest panel still shows categorize + fold working (no regression).
- The `box-ingest` CLI still works: `pnpm --filter @box-system/ingest ingest <url>`
  (full pipeline on the `.` entry unchanged).
- `grep -rn "node:" packages/ingest/src/browser.ts` returns nothing — the
  browser entry has no node builtins.
