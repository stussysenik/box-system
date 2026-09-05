// TypeScript declarations for non-TS imports the box() plugin
// compiles at dev time. The plugin's load() hook turns a .box
// file into { html, css, warnings, valid, ir }.
declare module '*.box' {
  export const html: string
  export const css: string
  export const warnings: ReadonlyArray<string>
  export const valid: boolean
  export const ir: unknown
}
