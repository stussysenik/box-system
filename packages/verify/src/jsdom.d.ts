// Ambient declaration for jsdom, which ships no type definitions.
// jsdom is a test-only dependency (used to validate that the telemetry
// selectors bind to compiled output without a real browser), so this
// ambient module declaration keeps the test code type-safe without
// adding a dependency for production consumers.
declare module 'jsdom' {
  export class JSDOM {
    constructor(html: string, options?: unknown)
    readonly window: Window & typeof globalThis
  }
}
