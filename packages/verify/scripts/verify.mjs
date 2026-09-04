#!/usr/bin/env node
// ============================================================
// BOX SYSTEM — CLI Verification Script
//
// Usage:
//   node scripts/verify.mjs <file.box>
//   node scripts/verify.mjs <file.box> --viewport 375x812
//   node scripts/verify.mjs <file.box> --json
//
// Exit codes:
//   0 = layout valid
//   1 = violations found
//   2 = compile error
// ============================================================

import { readFileSync } from 'node:fs'
import { compileBox, CSSFunctor, TailwindFunctor, StyleObjectFunctor } from '@box-system-core'

const args = process.argv.slice(2)
const file = args[0]

if (!file) {
  console.error('Usage: verify.mjs <file.box> [--functor css|tailwind|react] [--viewport WxH] [--json]')
  process.exit(2)
}

// Parse options
const functorArg = args.indexOf('--functor')
const functor = functorArg !== -1 ? args[functorArg + 1] : 'css'

const viewportArg = args.indexOf('--viewport')
const viewport = viewportArg !== -1
  ? (() => {
      const [w, h] = args[viewportArg + 1].split('x').map(Number)
      return { width: w, height: h }
    })()
  : { width: 1280, height: 720 }

const asJson = args.includes('--json')

// Select functor
const functors = { css: CSSFunctor, tailwind: TailwindFunctor, react: StyleObjectFunctor }
const selectedFunctor = functors[functor] ?? CSSFunctor

// Read + compile
const source = readFileSync(file, 'utf-8')
const result = compileBox(source, { functor: selectedFunctor })

if (!result.valid) {
  if (asJson) {
    console.log(JSON.stringify({ valid: false, errors: result.errors }, null, 2))
  } else {
    console.error('COMPILE ERRORS:')
    for (const e of result.errors) {
      console.error('  - ' + e)
    }
  }
  process.exit(2)
}

// Output
if (asJson) {
  console.log(JSON.stringify({
    valid: true,
    functor,
    html: result.output.html,
    css: result.output.css,
    warnings: result.output.warnings,
    ir: {
      nodeCount: countNodes(result.ir.root),
      maxDepth: maxDepth(result.ir.root),
    },
  }, null, 2))
} else {
  console.log('COMPILE OK')
  console.log('Functor: ' + functor)
  console.log('Viewport: ' + viewport.width + 'x' + viewport.height)
  console.log('Nodes: ' + countNodes(result.ir.root))
  console.log('')
  console.log('--- HTML ---')
  console.log(result.output.html)
  console.log('')
  console.log('--- CSS ---')
  console.log(result.output.css)
  if (result.output.warnings.length > 0) {
    console.log('')
    console.log('--- Warnings ---')
    for (const w of result.output.warnings) {
      console.log('  ! ' + w)
    }
  }
}

function countNodes(node) {
  let n = 1
  for (const c of node.children) n += countNodes(c)
  return n
}

function maxDepth(node) {
  if (node.children.length === 0) return 0
  return 1 + Math.max(...node.children.map(maxDepth))
}
