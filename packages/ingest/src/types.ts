// ============================================================
// BOX SYSTEM — Ingest Types
// The brownfield pipeline: git repo → tree → IR → emit.
// Every type here is readonly data. No hidden state.
// ============================================================

import type { LayoutIR } from '@box-system/core'

/** What kind of thing a file is — drives role + color in the map. */
export type FileCategory =
  | 'code'
  | 'config'
  | 'data'
  | 'doc'
  | 'media'
  | 'style'
  | 'test'
  | 'other'

/** A single node in the walked file tree. */
export interface TreeEntry {
  readonly name: string
  readonly path: string          // relative to repo root, e.g. "src/index.ts"
  readonly relDir: string        // relative dir, e.g. "src"
  readonly kind: 'file' | 'dir'
  readonly size: number          // bytes (0 for dirs)
  readonly category: FileCategory
  readonly children: ReadonlyArray<TreeEntry>
}

/** The walked repo, rooted. */
export interface RepoTree {
  readonly name: string
  readonly rootPath: string      // absolute path on disk
  readonly tree: TreeEntry
  readonly totalFiles: number
  readonly totalDirs: number
}

/** Resolved repo handle — local path or cloned remote. */
export interface RepoHandle {
  readonly url: string           // original input
  readonly kind: 'local' | 'remote'
  readonly localPath: string     // absolute path to read from
  readonly commit: string        // resolved HEAD sha (idempotency key)
}

/** Options for the ingest pipeline. */
export interface IngestOptions {
  /** Where to write the emitted page. Default: ./valoric-emit/<repo-name>/ */
  readonly outputDir?: string
  /** Max directory depth to expand. Default: 3 */
  readonly maxDepth?: number
  /** Which functor to emit with. Default: 'css' */
  readonly functor?: 'css' | 'tailwind' | 'tachyons' | 'unocss' | 'style-object'
  /** Extra directory names to skip (beyond the built-in set). */
  readonly skip?: ReadonlyArray<string>
}

/** Category annotation per node id — the fold's second output. */
export type CategoryMap = ReadonlyMap<string, FileCategory>

/** The fold's complete output: IR + the annotation the emit step styles by. */
export interface FoldResult {
  readonly ir: LayoutIR
  readonly categories: CategoryMap
  readonly repo: RepoTree
}

/** The emitted artifact. */
export interface EmitResult {
  readonly html: string
  readonly css: string
  readonly outputDir: string
  readonly entryFile: string
}

/** The full pipeline result. */
export interface IngestResult {
  readonly repo: RepoTree
  readonly fold: FoldResult
  readonly emit: EmitResult
  readonly handle: RepoHandle
}
