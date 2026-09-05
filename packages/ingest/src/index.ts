// ============================================================
// BOX SYSTEM — Ingest (brownfield pipeline)
//
//   git repo  →  resolve (idempotent cache)
//             →  walk (categorized tree)
//             →  fold (tree → LayoutIR)      ← the seam
//             →  emit (IR → responsive HTML)  ← the terminus
//
// Standalone, idempotent, arbitrarily expandable. The fold is a
// pure function — swap in a smarter fold (real CSS, git history,
// component graph) without touching resolve/walk/emit.
// ============================================================

import { resolveRepo, shortHash } from './git.js'
import { walkRepo } from './walker.js'
import { fold } from './fold.js'
import { emit } from './emit.js'
import type { IngestOptions, IngestResult } from './types.js'

export type { IngestOptions, IngestResult, RepoTree, TreeEntry, FoldResult, FileCategory } from './types.js'
export { categorizeFile } from './categorize.js'
export { fold } from './fold.js'
export { emit } from './emit.js'
export { walkRepo } from './walker.js'
export { resolveRepo, clearCache } from './git.js'

/**
 * Ingest any git repo and emit a responsive structure map.
 *
 * Idempotency: same repo + same resolved commit → byte-identical
 * output, no re-clone. Safe to run in CI, in a loop, at 3 AM.
 */
export async function ingestRepo(
  urlOrPath: string,
  opts: IngestOptions = {},
): Promise<IngestResult> {
  // 1. Resolve (idempotent cache + shallow clone)
  const handle = await resolveRepo(urlOrPath)

  // 2. Walk (deterministic, categorized tree)
  const repo = await walkRepo(handle.localPath, {
    maxDepth: opts.maxDepth,
    skip: opts.skip,
  })

  // 3. Fold (pure: tree → IR)
  const foldResult = fold(repo)

  // 4. Emit (IR → standalone HTML page)
  const slug = shortHash(handle.url) + '-' + handle.commit.slice(0, 8)
  const outputDir = opts.outputDir ?? `./valoric-emit/${slug}`
  const emitResult = await emit(foldResult, outputDir, { functor: opts.functor })

  return { repo, fold: foldResult, emit: emitResult, handle }
}
