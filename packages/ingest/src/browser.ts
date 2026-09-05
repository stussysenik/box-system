// ============================================================
// BOX SYSTEM — Ingest (browser-safe entry)
//
// The browser-safe surface of ingest: only the pure, portable
// parts with NO node builtins. This is what the hub imports.
//
//   fold            — RepoTree → LayoutIR × CategoryMap (pure)
//   categorizeFile  — file path → FileCategory (pure)
//
// Node-only parts (git resolve/walk/emit) live on the main entry
// (`index.ts`) and are NOT re-exported here.
// ============================================================

export { fold } from './fold.js'
export { categorizeFile } from './categorize.js'
export type { RepoTree, TreeEntry, FoldResult, FileCategory } from './types.js'
