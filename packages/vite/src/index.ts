// ============================================================
// BOX SYSTEM — Vite Plugin
//
// Usage:
//   import { box } from '@box-system/vite'
//   export default defineConfig({ plugins: [box()] })
//
// Features:
//   - Imports .box files as compiled layout modules
//   - HMR: edit .box files, see changes instantly
//   - Build-time validation: fails build on layout errors
//   - Dev overlay: shows runtime telemetry warnings
// ============================================================

import type { Plugin, ResolvedConfig } from 'vite'
import { compileBox, CSSFunctor, TailwindFunctor } from '@box-system/core'
import type { OutputFunctor, RenderOutput } from '@box-system/core'

// Re-export core for convenience
export { compileBox, CSSFunctor, TailwindFunctor, UnoCSSFunctor, TachyonsFunctor } from '@box-system/core'
export type { OutputFunctor, RenderOutput } from '@box-system/core'

// Dev verification overlay (the visual surface over the auditor)
export { mountVerificationOverlay } from './overlay.js'
export type { OverlayOptions } from './overlay.js'

export interface BoxPluginOptions {
  /** Output functor. Default: CSSFunctor */
  readonly functor?: OutputFunctor<RenderOutput>
  /** Fail build on layout errors. Default: true */
  readonly strict?: boolean
  /**
   * Dev verification overlay. Default: true.
   * - green/red geometry outlines over data-box-id elements
   * - live violation list + viewport scrubber
   * - works on .box pages (greenfield) AND any page (brownfield)
   */
  readonly overlay?: boolean
  /** File extension to treat as box.md. Default: '.box' */
  readonly extension?: string
  /** Overlay poll interval ms. Default: 500 */
  readonly pollMs?: number
}

/**
 * Vite plugin for .box file imports.
 *
 * @example
 * // vite.config.ts
 * import { box } from '@box-system/vite'
 * export default defineConfig({ plugins: [box()] })
 *
 * // App.box
 * box root { size: 100vw x 100vh }
 * box sidebar { size: 250px x auto }
 * root -> right sidebar
 *
 * // main.ts
 * import { html, css } from './App.box'
 */
export function box(options: BoxPluginOptions = {}): Plugin {
  const functor = options.functor ?? CSSFunctor
  const strict = options.strict ?? true
  const overlay = options.overlay ?? true
  const extension = options.extension ?? '.box'
  const pollMs = options.pollMs ?? 500

  let config: ResolvedConfig

  return {
    name: 'box-system',

    configResolved(resolved) {
      config = resolved
    },

    // Resolve .box imports
    resolveId(id) {
      if (id.endsWith(extension)) return id
      return null
    },

    // Load + compile .box files
    async load(id) {
      if (!id.endsWith(extension)) return null

      const fs = await import('node:fs/promises')
      const source = await fs.readFile(id, 'utf-8')
      const result = compileBox(source, { functor })

      if (strict && !result.valid) {
        const errors = result.errors.filter(e => e.startsWith('Error:'))
        this.error('BOX SYSTEM: layout validation failed:\n' + errors.join('\n'))
      }

      // Export the compiled output as an ES module
      const output = result.output
      return [
        'export const html = ' + JSON.stringify(output.html) + ';',
        'export const css = ' + JSON.stringify(output.css) + ';',
        'export const warnings = ' + JSON.stringify(output.warnings) + ';',
        'export const valid = ' + JSON.stringify(result.valid) + ';',
        'export const ir = ' + JSON.stringify(serializeIR(result.ir)) + ';',
      ].join('\n')
    },

    // Inject the visual verification overlay into EVERY page (brownfield),
    // not just .box modules. transformIndexHtml runs for the app shell.
    transformIndexHtml(html) {
      if (!overlay || config.command !== 'serve') return html
      const script = [
        '<script type="module">',
        '  import { mountVerificationOverlay } from "@box-system/vite/overlay";',
        '  mountVerificationOverlay({ pollMs: ' + pollMs + ' });',
        '</script>',
      ].join('\n')
      return html.replace('</body>', `${script}\n</body>`)
    },
  }
}

// Minimal IR serialization for the exported module
function serializeIR(ir: unknown): unknown {
  // JSON-safe snapshot of the IR tree
  return JSON.parse(JSON.stringify(ir))
}
