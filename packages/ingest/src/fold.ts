// ============================================================
// BOX SYSTEM — The fold
// The brownfield → IR seam. A pure function:
//
//     RepoTree → LayoutIR × CategoryMap
//
// Today it folds *structure* (the file tree). Tomorrow the same
// seam folds the repo's actual CSS, its HTML, its git history —
// the fold is arbitrarily expandable, the IR contract never
// changes.
//
// Layout model (renders cleanly through grid-auto-flow):
//   - root            → column (top-level dirs side by side)
//   - dir section     → row: label on top, contents tiled below
//   - subdir "card"   → a leaf tile (name + file count)
//   - file card       → a leaf tile (name), colored by category
//   - mobile bp       → root stacks down (responsive)
// ============================================================

import type {
  LayoutIR,
  LayoutNode,
  NodeLayout,
  SizedValue,
} from '@box-system/core'
import type { RepoTree, TreeEntry, FoldResult, FileCategory, CategoryMap } from './types.js'

// ── sizing helpers ──────────────────────────────────────────

const fluidAuto = (): SizedValue => ({ kind: 'fluid', mode: 'auto' })
const fixed = (px: number): SizedValue => ({ kind: 'fixed', value: px, unit: 'px' })

const TILE_W = 120
const TILE_H = 70

// ── id sanitization ─────────────────────────────────────────

/** Turn a repo-relative path into a valid, unique CSS class id. */
function safeId(path: string): string {
  const cleaned = path
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return cleaned || 'root'
}

// ── layout primitives ───────────────────────────────────────

const flowColumn = (): NodeLayout => ({ placement: 'flow', direction: 'column', gap: 12 })
const flowRow = (gap = 8): NodeLayout => ({ placement: 'flow', direction: 'row', gap })
const rootLayout = (): NodeLayout => ({ placement: 'root' })

// ── node construction ───────────────────────────────────────

function leaf(
  id: string,
  role: LayoutNode['role'],
  w: SizedValue,
  h: SizedValue,
): LayoutNode {
  return {
    id,
    role,
    sizing: { width: w, height: h },
    spacing: { padding: { top: 8, right: 8, bottom: 8, left: 8 }, margin: { top: 0, right: 0, bottom: 0, left: 0 } },
    layout: flowRow(),
    constraints: [],
    children: [],
  }
}

/** A file → a leaf tile. */
function fileNode(entry: TreeEntry): LayoutNode {
  return leaf(safeId(entry.path), 'leaf', fixed(TILE_W), fixed(TILE_H))
}

/** A subdir → a group card tile (name + count). */
function groupCard(entry: TreeEntry, count: number): LayoutNode {
  const n = leaf(safeId(entry.path) + '-card', 'container', fixed(TILE_W), fixed(TILE_H))
  return n
}

/** A directory section: label row + contents row. */
function dirSection(entry: TreeEntry, contents: LayoutNode[]): LayoutNode {
  const labelId = safeId(entry.path) + '-label'
  const label: LayoutNode = {
    id: labelId,
    role: 'text',
    sizing: { width: fluidAuto(), height: fixed(28) },
    spacing: { padding: { top: 0, right: 0, bottom: 4, left: 0 }, margin: { top: 0, right: 0, bottom: 0, left: 0 } },
    layout: rootLayout(),
    constraints: [],
    children: [],
  }

  const contentsRow: LayoutNode = {
    id: safeId(entry.path) + '-files',
    role: 'container',
    sizing: { width: fluidAuto(), height: fluidAuto() },
    spacing: { padding: { top: 0, right: 0, bottom: 0, left: 0 }, margin: { top: 0, right: 0, bottom: 0, left: 0 } },
    layout: flowRow(8),
    constraints: [],
    children: contents,
  }

  return {
    id: safeId(entry.path),
    role: 'container',
    sizing: { width: fluidAuto(), height: fluidAuto() },
    spacing: { padding: { top: 16, right: 16, bottom: 16, left: 16 }, margin: { top: 0, right: 0, bottom: 0, left: 0 } },
    layout: flowColumn(),
    constraints: [],
    children: [label, contentsRow],
  }
}

// ── recursive fold ──────────────────────────────────────────

function countFiles(entry: TreeEntry): number {
  if (entry.kind === 'file') return 1
  return entry.children.reduce((n, c) => n + countFiles(c), 0)
}

/** Fold a tree entry into a LayoutNode, collecting categories. */
function foldEntry(entry: TreeEntry, categories: Map<string, FileCategory>): LayoutNode {
  categories.set(safeId(entry.path), entry.category)

  if (entry.kind === 'file') {
    return fileNode(entry)
  }

  // Directory: tile its subdirs (as group cards) + its files.
  const contents: LayoutNode[] = []
  for (const child of entry.children) {
    if (child.kind === 'dir') {
      contents.push(groupCard(child, countFiles(child)))
      categories.set(safeId(child.path) + '-card', child.category)
    } else {
      contents.push(foldEntry(child, categories))
    }
  }

  return dirSection(entry, contents)
}

// ── public fold ─────────────────────────────────────────────

/**
 * Fold a RepoTree into box-system's IR plus a category annotation.
 *
 * Pure: same RepoTree → same IR × same CategoryMap, every time.
 * This is what makes the emitted structure map reproducible and
 * the pipeline idempotent.
 */
export function fold(repo: RepoTree): FoldResult {
  const categories = new Map<string, FileCategory>()
  categories.set('root', 'other')

  // Top-level: each child of the repo root becomes a section.
  const sections: LayoutNode[] = []
  const rootChildren = repo.tree.children

  // Separate top-level files from dirs; files go in a synthetic section.
  const topFiles: LayoutNode[] = []
  for (const child of rootChildren) {
    if (child.kind === 'file') topFiles.push(foldEntry(child, categories))
  }
  for (const child of rootChildren) {
    if (child.kind === 'dir') sections.push(foldEntry(child, categories))
  }

  const rootChildrenNodes: LayoutNode[] = []
  if (topFiles.length > 0) {
    rootChildrenNodes.push(dirSection(
      { name: repo.name, path: '', relDir: '', kind: 'dir', size: 0, category: 'other', children: [] },
      topFiles,
    ))
  }
  rootChildrenNodes.push(...sections)

  // Base root: row (sections side by side on wide screens).
  // grid-auto-flow: row = horizontal flow, wraps to new rows.
  const rootNode: LayoutNode = {
    id: 'root',
    role: 'container',
    sizing: { width: fluidAuto(), height: fluidAuto() },
    spacing: { padding: { top: 24, right: 24, bottom: 24, left: 24 }, margin: { top: 0, right: 0, bottom: 0, left: 0 } },
    layout: { placement: 'flow', direction: 'row', gap: 24 },
    constraints: [],
    children: rootChildrenNodes,
  }

  // Mobile breakpoint (max-width 768): stack sections vertically.
  // grid-auto-flow: column = vertical flow, one section per row.
  const mobileRoot: LayoutNode = {
    ...rootNode,
    layout: { placement: 'flow', direction: 'column', gap: 16 },
  }

  const ir: LayoutIR = {
    root: rootNode,
    breakpoints: [
      { name: 'mobile', minWidth: 768, root: mobileRoot },
    ],
  }

  return { ir, categories, repo }
}
