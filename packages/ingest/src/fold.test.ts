// ============================================================
// BOX SYSTEM — Fold tests
// Proves the critical property: the fold is a pure function.
// Same RepoTree → same IR, every time (idempotency).
// ============================================================

import { describe, it, expect } from 'vitest'
import { fold } from './fold.js'
import { categorizeFile } from './categorize.js'
import type { RepoTree, TreeEntry } from './types.js'

// A small, deterministic fixture tree.
function fixtureTree(): RepoTree {
  const mkFile = (path: string, size = 100): TreeEntry => ({
    name: path.split('/').pop()!,
    path,
    relDir: path.includes('/') ? path.split('/').slice(0, -1).join('/') : '',
    kind: 'file',
    size,
    category: categorizeFile(path),
    children: [],
  })

  const src: TreeEntry = {
    name: 'src',
    path: 'src',
    relDir: '',
    kind: 'dir',
    size: 0,
    category: 'other',
    children: [
      mkFile('src/index.ts'),
      mkFile('src/parser.ts'),
      mkFile('src/parser.test.ts'),
      {
        name: 'components',
        path: 'src/components',
        relDir: 'src',
        kind: 'dir',
        size: 0,
        category: 'other',
        children: [mkFile('src/components/Button.tsx'), mkFile('src/components/Card.tsx')],
      },
    ],
  }

  return {
    name: 'test-repo',
    rootPath: '/tmp/test-repo',
    tree: {
      name: 'test-repo',
      path: '',
      relDir: '',
      kind: 'dir',
      size: 0,
      category: 'other',
      children: [
        src,
        mkFile('README.md'),
        mkFile('package.json'),
        mkFile('tsconfig.json'),
        mkFile('logo.png'),
      ],
    },
    totalFiles: 9,
    totalDirs: 3,
  }
}

describe('categorizeFile', () => {
  it('classifies code files', () => {
    expect(categorizeFile('src/index.ts')).toBe('code')
    expect(categorizeFile('main.py')).toBe('code')
    expect(categorizeFile('lib.rs')).toBe('code')
  })

  it('classifies by directory hint (test files)', () => {
    expect(categorizeFile('src/parser.test.ts')).toBe('test')
    expect(categorizeFile('tests/main.ts')).toBe('test')
    expect(categorizeFile('__tests__/a.js')).toBe('test')
  })

  it('classifies config, doc, media', () => {
    expect(categorizeFile('package.json')).toBe('config')
    expect(categorizeFile('README.md')).toBe('doc')
    expect(categorizeFile('logo.png')).toBe('media')
  })
})

describe('fold', () => {
  it('is pure: same tree → structurally equal IR', () => {
    const tree = fixtureTree()
    const a = fold(tree)
    const b = fold(tree)
    expect(JSON.stringify(a.ir)).toEqual(JSON.stringify(b.ir))
  })

  it('is pure: categories are equal across runs', () => {
    const tree = fixtureTree()
    const a = fold(tree).categories
    const b = fold(tree).categories
    expect([...a.entries()].sort()).toEqual([...b.entries()].sort())
  })

  it('preserves the repo reference', () => {
    const tree = fixtureTree()
    const result = fold(tree)
    expect(result.repo).toBe(tree)
  })

  it('emits a root node with the top-level sections as children', () => {
    const tree = fixtureTree()
    const { ir } = fold(tree)
    expect(ir.root.id).toBe('root')
    // root children = synthetic top-files section + src dir section
    expect(ir.root.children.length).toBeGreaterThanOrEqual(1)
  })

  it('includes a mobile breakpoint', () => {
    const tree = fixtureTree()
    const { ir } = fold(tree)
    expect(ir.breakpoints.length).toBe(1)
    expect(ir.breakpoints[0]!.name).toBe('mobile')
  })
})
