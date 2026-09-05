// ============================================================
// BOX SYSTEM — Verify (browser-safe entry)
//
// The browser-safe surface of verify: only the pure, portable
// functions with NO node builtins. This is what the hub imports.
//
//   deriveSuggestions  — violations → fix instructions (pure)
//   filterViolations   — remove overlap false-positives (pure)
//
// Node-only parts (verifyLayout, renderAndAudit, agent tool) live
// on the main entry (index.ts) and are NOT re-exported here.
// ============================================================

export { deriveSuggestions } from './suggestions.js'
export { filterViolations } from './filter.js'
export type { FixSuggestion, Violation, TelemetryReport, Viewport } from './types.js'
