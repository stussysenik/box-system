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
export { compileBox, CSSFunctor, TailwindFunctor } from '@box-system/core'
export type { OutputFunctor, RenderOutput } from '@box-system/core'

export interface BoxPluginOptions {
  /** Output functor. Default: CSSFunctor */
  readonly functor?: OutputFunctor<RenderOutput>
  /** Fail build on layout errors. Default: true */
  readonly strict?: boolean
  /** Enable dev overlay with telemetry. Default: true */
  readonly overlay?: boolean
  /** File extension to treat as box.md. Default: '.box' */
  readonly extension?: string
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

    // Transform: inject dev overlay script
    transform(code, id) {
      if (!overlay || !id.endsWith(extension)) return null
      if (config.command !== 'serve') return null

      // Append a dev-only overlay that runs telemetry in browser
      const overlayScript = [
        '',
        '// BOX SYSTEM dev overlay',
        'if (typeof window !== "undefined") {',
        '  import("@box-system/telemetry").then(m => {',
        '    const report = m.auditLayout(document);',
        '    if (!report.valid) {',
        '      console.warn("[BOX SYSTEM] Layout violations:", report.violations);',
        '    }',
        '  });',
        '}',
      ].join('\n')

      return code + overlayScript
    },
  }
}

// Minimal IR serialization for the exported module
function serializeIR(ir: unknown): unknown {
  // JSON-safe snapshot of the IR tree
  return JSON.parse(JSON.stringify(ir))
}
