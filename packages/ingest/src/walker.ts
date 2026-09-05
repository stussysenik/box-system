// ============================================================
// BOX SYSTEM — Tree walker
// Reads a directory from disk into a categorized RepoTree.
// Pure-ish: output is a pure function of (path, skip-set, maxDepth).
// Walk order is deterministic (sorted) so the fold is reproducible.
// ============================================================

import { readdir, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import type { TreeEntry, RepoTree } from './types.js'
import { categorizeFile } from './categorize.js'

/** Directories never worth expanding in a structure map. */
const DEFAULT_SKIP: ReadonlySet<string> = new Set([
  '.git', 'node_modules', 'dist', 'build', '.next', '.nuxt',
  '.output', '.cache', '.turbo', 'coverage', '.venv', 'vendor',
  '__pycache__', '.gradle', 'target', 'out', 'bin', 'obj',
  '.idea', '.vscode', '.expo', '.vercel',
])

export interface WalkOptions {
  readonly maxDepth?: number
  readonly skip?: ReadonlyArray<string>
}

async function walkDir(
  absPath: string,
  relPath: string,
  depth: number,
  maxDepth: number,
  skip: ReadonlySet<string>,
): Promise<TreeEntry> {
  const name = basename(absPath)
  const children: TreeEntry[] = []

  if (depth < maxDepth) {
    const entries = await readdir(absPath, { withFileTypes: true })
    const dirs: typeof entries = []
    const files: typeof entries = []

    for (const e of entries) {
      if (skip.has(e.name)) continue
      if (e.name.startsWith('.') && e.name !== '.github' && e.name !== '.vscode') {
        // skip dotfiles/dirs except a few; keeps the map clean
        if (e.name !== '.env' && e.name !== '.gitignore') continue
      }
      if (e.isDirectory()) dirs.push(e)
      else if (e.isFile()) files.push(e)
    }

    // Deterministic: sorted by name, dirs first.
    dirs.sort((a, b) => a.name.localeCompare(b.name))
    files.sort((a, b) => a.name.localeCompare(b.name))

    for (const d of dirs) {
      const childRel = relPath ? `${relPath}/${d.name}` : d.name
      children.push(await walkDir(`${absPath}/${d.name}`, childRel, depth + 1, maxDepth, skip))
    }
    for (const f of files) {
      const childRel = relPath ? `${relPath}/${f.name}` : f.name
      const s = await stat(`${absPath}/${f.name}`)
      children.push({
        name: f.name,
        path: childRel,
        relDir: relPath,
        kind: 'file',
        size: s.size,
        category: categorizeFile(childRel),
        children: [],
      })
    }
  }

  return {
    name,
    path: relPath,
    relDir: '',
    kind: 'dir',
    size: 0,
    category: 'other',
    children,
  }
}

/** Count files / dirs in a walked tree (for metadata). */
function countTree(t: TreeEntry): { files: number; dirs: number } {
  let files = 0
  let dirs = 0
  const walk = (n: TreeEntry) => {
    if (n.kind === 'file') files++
    else {
      dirs++
      n.children.forEach(walk)
    }
  }
  walk(t)
  return { files, dirs }
}

/**
 * Walk a local directory into a RepoTree.
 * Deterministic: same path + same options → byte-identical tree.
 */
export async function walkRepo(localPath: string, opts: WalkOptions = {}): Promise<RepoTree> {
  const maxDepth = opts.maxDepth ?? 3
  const skip = new Set([...DEFAULT_SKIP, ...(opts.skip ?? [])])
  const tree = await walkDir(localPath, '', 0, maxDepth, skip)
  const { files, dirs } = countTree(tree)
  return {
    name: basename(localPath),
    rootPath: localPath,
    tree,
    totalFiles: files,
    totalDirs: dirs,
  }
}
