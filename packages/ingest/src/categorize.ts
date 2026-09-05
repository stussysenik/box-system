// ============================================================
// BOX SYSTEM — File categorization
// Pure classification: file path → FileCategory.
// The seam where "anything git" becomes structured intent.
// Arbitrarily expandable: add extension buckets without touching
// the rest of the pipeline.
// ============================================================

import type { FileCategory } from './types.js'

/** Extension → category. Order matters: first match wins. */
const EXT_BUCKETS: ReadonlyArray<readonly [FileCategory, ReadonlyArray<string>]> = [
  ['code', [
    'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs',
    'py', 'rb', 'rs', 'go', 'java', 'kt', 'kts',
    'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'swift',
    'scala', 'clj', 'cljs', 'cljc',
    'ex', 'exs', 'erl', 'hrl', 'hs', 'elm',
    'lua', 'r', 'jl', 'nim', 'zig', 'v',
  ]],
  ['style', ['css', 'scss', 'sass', 'less', 'styl']],
  ['media', [
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg',
    'ico', 'bmp', 'tiff',
    'mp4', 'webm', 'mov', 'avi',
    'mp3', 'wav', 'ogg', 'flac',
    'woff', 'woff2', 'ttf', 'otf', 'eot',
  ]],
  ['data', ['json', 'yaml', 'yml', 'toml', 'xml', 'csv', 'sql', 'db', 'sqlite']],
  ['doc', ['md', 'mdx', 'txt', 'rst', 'org', 'tex', 'adoc']],
]

/** Filename (not extension) → category, for files like Dockerfile, LICENSE. */
const NAME_MAP: ReadonlyMap<string, FileCategory> = new Map([
  ['LICENSE', 'doc'],
  ['LICENSE.md', 'doc'],
  ['README', 'doc'],
  ['README.md', 'doc'],
  ['Dockerfile', 'config'],
  ['Makefile', 'config'],
  ['Rakefile', 'config'],
  ['Gemfile', 'config'],
  ['Procfile', 'config'],
  ['.gitignore', 'config'],
  ['.env', 'config'],
  ['.env.example', 'config'],
  ['package.json', 'config'],
  ['tsconfig.json', 'config'],
])

/** Directory-name hints that override a file's extension bucket. */
const DIR_HINTS: ReadonlyArray<readonly [string, FileCategory]> = [
  ['test', 'test'],
  ['tests', 'test'],
  ['__tests__', 'test'],
  ['spec', 'test'],
  ['specs', 'test'],
  ['e2e', 'test'],
  ['cypress', 'test'],
  ['__mocks__', 'test'],
  ['mock', 'test'],
  ['mocks', 'test'],
  ['assets', 'media'],
  ['images', 'media'],
  ['img', 'media'],
  ['public', 'media'],
  ['static', 'media'],
  ['docs', 'doc'],
  ['doc', 'doc'],
  ['documentation', 'doc'],
  ['styles', 'style'],
  ['css', 'style'],
  ['data', 'data'],
]

function extOf(filename: string): string {
  const dot = filename.lastIndexOf('.')
  if (dot <= 0) return ''          // no ext, or dotfile like .env
  return filename.slice(dot + 1).toLowerCase()
}

/**
 * Classify a file path into a category.
 * Precedence: exact filename → test-infix → parent-dir hint → extension bucket → other.
 */
export function categorizeFile(path: string): FileCategory {
  const parts = path.split('/')
  const name = parts[parts.length - 1] ?? path

  // 1. Exact-filename match (LICENSE, Dockerfile, …)
  const byName = NAME_MAP.get(name)
  if (byName) return byName

  // 2. Test-infix: foo.test.ts, bar.spec.js → test (regardless of parent dir)
  const lower = name.toLowerCase()
  if (/\.test\./.test(lower) || /\.spec\./.test(lower) || /\.tests\./.test(lower)) {
    return 'test'
  }

  // 3. Parent-directory hint (tests/main.ts → test)
  for (let i = 0; i < parts.length - 1; i++) {
    const hint = DIR_HINTS.find(([dir]) => dir === parts[i])
    if (hint) return hint[1]
  }

  // 4. Extension bucket
  const ext = extOf(name)
  for (const [cat, exts] of EXT_BUCKETS) {
    if (exts.includes(ext)) return cat
  }

  return 'other'
}
