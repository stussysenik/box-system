// ============================================================
// BOX SYSTEM — Verification Loop
//
// Ties the compiler + telemetry together:
//   1. Compile box.md -> HTML + CSS
//   2. Mount in headless browser
//   3. Run telemetry auditor against rendered DOM
//   4. Return structured report with fix suggestions
//
// This is the "proof milestone": AI generates box.md,
// compiles it, renders it, detects errors via DOM telemetry,
// and self-corrects.
// ============================================================

export { verifyLayout, type VerifyOptions, type VerifyResult } from './verify.js'
export { createAgentTool } from './agent-tool.js'
export { generateSuggestions } from './suggestions.js'
