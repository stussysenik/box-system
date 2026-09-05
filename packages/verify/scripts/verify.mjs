#!/usr/bin/env node
// ============================================================
// BOX SYSTEM — CLI verifier
// Usage: box-verify <file.boxmd> [--width W] [--height H]
//
// Reads a box.md file, runs the headless verification loop, and
// prints the report as JSON. Exit code 0 if the layout is valid,
// 1 if any violations were found (suitable for CI gating).
// ============================================================

import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// Resolve the built package entry relative to this script's location.
// scripts/verify.mjs -> dist/index.js
const here = dirname(fileURLToPath(import.meta.url))
const distEntry = join(here, '..', 'dist', 'index.js')

const { verifyLayout, BrowserUnavailableError } = await import(distEntry)

function parseArgs(argv) {
  const args = argv.slice(2)
  const file = args.find((a) => !a.startsWith('--'))
  const width = args.indexOf('--width')
  const height = args.indexOf('--height')
  return {
    file,
    viewport: {
      width: width !== -1 ? Number(args[width + 1]) : undefined,
      height: height !== -1 ? Number(args[height + 1]) : undefined,
    },
  }
}

const { file, viewport: viewportArg } = parseArgs(process.argv)

if (!file) {
  console.error('Usage: box-verify <file.boxmd> [--width W] [--height H]')
  console.error('Verifies a box.md layout renders without overflow or overlap.')
  process.exit(2)
}

const source = await readFile(resolve(file), 'utf8')

const viewport = {
  width: viewportArg.width ?? 1280,
  height: viewportArg.height ?? 800,
}

let result
try {
  result = await verifyLayout({ boxmd: source, viewport })
} catch (err) {
  if (err instanceof BrowserUnavailableError) {
    console.error('ERROR: ' + err.message)
    process.exit(2)
  }
  throw err
}

const output = {
  valid: result.valid,
  viewport,
  violationCount: result.violations.length,
  violations: result.violations.map((v) => ({
    type: v.type,
    element: v.element,
    detail: v.detail,
  })),
  suggestions: result.suggestions.map((s) => ({
    kind: s.kind,
    element: s.element,
    problem: s.problem,
    instruction: s.instruction,
  })),
  elements: result.report.elements.map((e) => ({
    id: e.id,
    rect: {
      x: e.boundingRect.x,
      y: e.boundingRect.y,
      width: e.boundingRect.width,
      height: e.boundingRect.height,
    },
  })),
}

console.log(JSON.stringify(output, null, 2))

process.exit(result.valid ? 0 : 1)
