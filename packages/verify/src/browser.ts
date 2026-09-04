// ============================================================
// BOX SYSTEM — Headless Browser Driver
// Launches a headless Chromium via playwright-core, mounts the
// compiled HTML + CSS, injects the telemetry auditor, and runs
// it against the live DOM.
//
// The telemetry auditor (from @box-system/telemetry) is browser
// code. We inject its full module source into the page so the
// audit runs in a real layout engine — no simulation.
// ============================================================

import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import type { Viewport, TelemetryReport } from './types.js'

/** Minimal structural type for what we use from playwright-core. */
interface BrowserLike {
  close(): Promise<void>
  newPage(): Promise<PageLike>
}

interface PageLike {
  setViewportSize(size: { width: number; height: number }): Promise<void>
  setContent(html: string, options?: { waitUntil?: string }): Promise<void>
  addScriptTag(options: { content: string }): Promise<unknown>
  evaluate<T>(fn: () => T): Promise<T>
}

const require = createRequire(import.meta.url)

/** Base CSS injected before the compiled CSS to give layout context. */
const BASE_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; }
`

/**
 * Thrown when playwright-core is not installed. The verify loop
 * cannot run without a browser; the caller should surface this
 * clearly (it is NOT a layout violation).
 */
export class BrowserUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BrowserUnavailableError'
  }
}

/**
 * Dynamically imports playwright-core. Throws BrowserUnavailableError
 * if the package is not installed, so callers can degrade gracefully.
 */
async function importPlaywright(): Promise<typeof import('playwright-core')> {
  try {
    return await import('playwright-core')
  } catch (err) {
    throw new BrowserUnavailableError(
      'playwright-core is not installed. Run `pnpm add -w playwright-core` ' +
      '(and `pnpm playwright install chromium`) to enable headless verification. ' +
      'Original error: ' + (err as Error).message
    )
  }
}

/**
 * Resolves the telemetry auditor module source from the installed
 * @box-system/telemetry package.
 *
 * Resolution strategy: this is a private workspace-internal tool, so
 * the reliable path is the monorepo sibling, located two levels up
 * from the verify package root (works identically from src/ and dist/
 * because both sit directly under packages/verify/). A node-resolved
 * fallback is attempted first for non-workspace installs.
 *
 * Returns the module source with its ESM `export` statement stripped
 * so it can be injected as a classic <script> and the audit functions
 * become globals on the page.
 */
async function loadAuditorSource(): Promise<string> {
  const here = dirname(fileURLToPath(import.meta.url))
  // packages/verify/{src|dist} -> packages/ -> packages/telemetry/dist/index.js
  const monorepoPath = resolve(here, '..', '..', 'telemetry', 'dist', 'index.js')

  const candidates = [
    // 1. Monorepo sibling (primary — robust across src/dist and pnpm layouts).
    () => monorepoPath,
    // 2. Node-resolved package root, with dist appended (non-workspace installs).
    () => resolve(dirname(require.resolve('@box-system/telemetry/package.json')), 'dist', 'index.js'),
  ]

  let resolvedPath: string | undefined
  for (const tryResolve of candidates) {
    try {
      const p = tryResolve()
      await readFile(p, 'utf8') // confirm it exists before committing
      resolvedPath = p
      break
    } catch {
      // try next
    }
  }

  if (!resolvedPath) {
    throw new BrowserUnavailableError(
      'Could not locate @box-system/telemetry/dist/index.js. ' +
      'Ensure the telemetry package is built (`pnpm --filter @box-system/telemetry build`).'
    )
  }

  const raw = await readFile(resolvedPath, 'utf8')
  // Strip the trailing `export { ... }` so the source is a classic script.
  return raw.replace(/export\s*\{[^}]*\}\s*;?/g, '').trim()
}

/**
 * Launches a headless Chromium. playwright-core finds the cached
 * browser automatically via PLAYWRIGHT_BROWSERS_PATH (defaults to
 * ~/.cache/ms-playwright), where chromium-1200 is already installed.
 */
async function launchBrowser(): Promise<BrowserLike> {
  const playwright = await importPlaywright()
  return playwright.chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  }) as unknown as BrowserLike
}

/**
 * Renders the compiled HTML + CSS in a headless page and runs the
 * telemetry auditor against the resulting DOM.
 *
 * @param html  Compiled HTML (must contain data-box-id attributes).
 * @param css   Compiled CSS to scope the layout.
 * @param viewport  Pixel size of the virtual viewport.
 * @returns The telemetry report produced by the live audit.
 */
export async function renderAndAudit(
  html: string,
  css: string,
  viewport: Viewport,
): Promise<TelemetryReport> {
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    await page.setViewportSize({ width: viewport.width, height: viewport.height })

    const documentHtml = buildDocument(html, css, viewport)
    await page.setContent(documentHtml, { waitUntil: 'load' })

    // Inject the telemetry auditor as a classic script so its
    // functions (auditLayout, serializeReport) become page globals.
    const auditorSource = await loadAuditorSource()
    await page.addScriptTag({ content: auditorSource })

    // Run the audit against the live document.
    const report = await page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const win = window as unknown as { auditLayout: (root?: unknown) => TelemetryReport }
      return win.auditLayout(document)
    })

    return report
  } finally {
    await browser.close()
  }
}

/**
 * Wraps compiled HTML + CSS into a full document the browser can
 * render. The compiled CSS already defines `.box-system`, `.root`,
 * etc.; we just provide a neutral viewport-sized body.
 */
function buildDocument(html: string, css: string, _viewport: Viewport): string {
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>${BASE_CSS}</style>
    <style>${css}</style>
  </head>
  <body>
    <div class="box-system">${html}</div>
  </body>
</html>`
}
