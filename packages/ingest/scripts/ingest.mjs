#!/usr/bin/env node
// ============================================================
// BOX SYSTEM — Brownfield ingest CLI
// Usage: box-ingest <repo-url-or-path> [options]
//
//   box-ingest https://github.com/user/repo
//   box-ingest ./my-project --max-depth 2
//   box-ingest ./my-project --functor tailwind --output ./out
//
// Ingests any git repo, folds it into box-system's IR, and emits
// a responsive structure map. Idempotent: re-running on the same
// repo (same commit) produces byte-identical output, no re-clone.
// ============================================================

import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const distEntry = join(here, '..', 'dist', 'index.js')

const { ingestRepo, clearCache } = await import(distEntry)

function parseArgs(argv) {
  const args = argv.slice(2)
  const repo = args.find((a) => !a.startsWith('--'))
  const get = (flag) => {
    const i = args.indexOf(flag)
    return i !== -1 ? args[i + 1] : undefined
  }
  return {
    repo,
    output: get('--output'),
    functor: get('--functor'),
    maxDepth: get('--maxDepth') ? Number(get('--maxDepth')) : undefined,
    clear: args.includes('--clear-cache'),
  }
}

const { repo, output, functor, maxDepth, clear } = parseArgs(process.argv)

if (clear) {
  await clearCache()
  console.log('Ingest cache cleared.')
  process.exit(0)
}

if (!repo) {
  console.error('Usage: box-ingest <repo-url-or-path> [--output dir] [--functor css|tailwind|tachyons|unocss|style-object] [--maxDepth n] [--clear-cache]')
  console.error('')
  console.error('Ingests any git repo and emits a responsive structure map.')
  console.error('Idempotent: same repo + same commit → byte-identical output.')
  process.exit(2)
}

const result = await ingestRepo(repo, { outputDir: output, functor, maxDepth })

console.log('✓ Ingested:', result.handle.url)
console.log('  kind:    ', result.handle.kind)
console.log('  commit:  ', result.handle.commit.slice(0, 12))
console.log('  files:   ', result.repo.totalFiles)
console.log('  dirs:    ', result.repo.totalDirs)
console.log('  functor: ', result.fold.ir.root.role)
console.log('  emitted: ', result.emit.entryFile)
