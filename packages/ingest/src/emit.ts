// ============================================================
// BOX SYSTEM — Emit
// The fixed terminus of the pipeline. Consumes a FoldResult and
// renders it through box-system's functor into a self-contained,
// responsive HTML page. Same FoldResult → same bytes (idempotent).
// ============================================================

import { resolve, join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import {
  CSSFunctor,
  TailwindFunctor,
  TachyonsFunctor,
  UnoCSSFunctor,
  StyleObjectFunctor,
} from '@box-system/core'
import type { OutputFunctor, RenderOutput } from '@box-system/core'
import type { FoldResult, EmitResult, FileCategory } from './types.js'

/** Pick the functor by name. Adding a target = one line here. */
function pickFunctor(name: string): OutputFunctor<RenderOutput> {
  switch (name) {
    case 'tailwind': return TailwindFunctor
    case 'tachyons': return TachyonsFunctor
    case 'unocss': return UnoCSSFunctor
    case 'style-object': return StyleObjectFunctor
    default: return CSSFunctor
  }
}

/** Per-category accent colors (the four-crayon semantic from D-C20). */
const CATEGORY_COLORS: Readonly<Record<FileCategory, { bg: string; border: string; label: string }>> = {
  code:   { bg: '#1e293b', border: '#5C7CFF', label: 'code' },
  config: { bg: '#2a2410', border: '#d9a300', label: 'config' },
  data:   { bg: '#1a2332', border: '#6b7280', label: 'data' },
  doc:    { bg: '#14231a', border: '#2e7d32', label: 'doc' },
  media:  { bg: '#241a2e', border: '#a855f7', label: 'media' },
  style:  { bg: '#1a2230', border: '#2563eb', label: 'style' },
  test:   { bg: '#1a2a24', border: '#14b8a6', label: 'test' },
  other:  { bg: '#1a1a20', border: '#4b5563', label: 'other' },
}

/** Inject category accent rules + structure-map chrome. */
function extraStyles(categories: FoldResult['categories']): string {
  const seen = new Set<FileCategory>()
  let rules = `
/* ── Structure map chrome ─────────────────────────────── */
.structure-map { font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; color: #ededf0; background: #0e0e10; min-height: 100vh; }
.structure-map h1 { font-size: 20px; font-weight: 600; margin: 0 0 4px; }
.structure-map .meta { font-size: 12px; color: #9a9aa6; margin: 0 0 24px; }
.tile { border-radius: 4px; display: flex; align-items: flex-end; justify-content: flex-start; padding: 6px; font-size: 11px; line-height: 1.3; word-break: break-word; overflow: hidden; }
.tile .tname { font-weight: 500; }
.grouplabel { font-size: 12px; font-weight: 600; color: #ededf0; text-transform: uppercase; letter-spacing: 0.04em; }
.dir-section { background: #17171c; border: 1px solid #2c2c35; border-radius: 6px; }
`

  for (const cat of categories.values()) {
    if (seen.has(cat)) continue
    seen.add(cat)
    const c = CATEGORY_COLORS[cat]
    rules += `.tile.cat-${cat} { background: ${c.bg}; border: 1px solid ${c.border}; }\n`
  }
  return rules
}

/** Decorate functor HTML with class names for category styling. */
function decorateHtml(
  html: string,
  categories: FoldResult['categories'],
): string {
  let out = html
  for (const [id, cat] of categories) {
    // Add cat-${cat} to every node that has class="id".
    const re = new RegExp(`class="(${id})"`, 'g')
    out = out.replace(re, `class="$1 cat-${cat}"`)
  }
  return out
}

export interface EmitOptions {
  readonly functor?: 'css' | 'tailwind' | 'tachyons' | 'unocss' | 'style-object'
}

/**
 * Emit a FoldResult to a standalone HTML page.
 * Idempotent: writes to a content-addressed-ish dir; same input
 * overwrites with identical bytes.
 */
export async function emit(
  fold: FoldResult,
  outputDir: string,
  opts: EmitOptions = {},
): Promise<EmitResult> {
  const functor = pickFunctor(opts.functor ?? 'css')
  const rendered = functor.render(fold.ir)

  const html = decorateHtml(rendered.html, fold.categories)
  const extra = extraStyles(fold.categories)

  const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${fold.repo.name} — structure map</title>
  <style>
${rendered.stylesheet}

${extra}
  </style>
</head>
<body>
  <div class="structure-map">
    <h1>${fold.repo.name}</h1>
    <p class="meta">${fold.repo.totalFiles} files · ${fold.repo.totalDirs} directories · emitted via ${rendered.metadata.functor}</p>
    <div class="box-system">
${html}
    </div>
  </div>
</body>
</html>
`

  const absDir = resolve(outputDir)
  await mkdir(absDir, { recursive: true })
  const entryFile = join(absDir, 'index.html')
  await writeFile(entryFile, page, 'utf8')

  return {
    html: page,
    css: rendered.stylesheet + '\n' + extra,
    outputDir: absDir,
    entryFile,
  }
}
