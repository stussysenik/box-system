// ============================================================
// BOX SYSTEM — Verify Package (public API)
// Headless browser verification loop tying the compiler and
// telemetry auditor together for AI-agent self-correction.
// ============================================================

export { verifyLayout } from './verify.js'
export { createAgentTool } from './agent-tool.js'
export { deriveSuggestions } from './suggestions.js'
export { filterViolations } from './filter.js'
export { renderAndAudit, BrowserUnavailableError } from './browser.js'

export type {
  VerifyOptions,
  VerifyResult,
  FixSuggestion,
  Viewport,
  TelemetryReport,
  Violation,
} from './types.js'

export type { AgentTool, AgentToolOptions, AgentToolResult } from './agent-tool.js'
