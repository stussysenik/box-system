// ============================================================
// BOX SYSTEM — AI Agent Tool Definition
//
// Returns a tool definition suitable for LLM function-calling.
// The AI agent calls this tool in its execution loop to
// verify and self-correct layouts.
// ============================================================

export interface AgentToolDefinition {
  readonly name: string
  readonly description: string
  readonly inputSchema: {
    readonly type: 'object'
    readonly properties: Record<string, { type: string; description: string }>
    readonly required: ReadonlyArray<string>
  }
}

/**
 * Creates a tool definition for the verify_layout function.
 * Plug this into your LLM's tool/function-calling config.
 *
 * @example
 * // With Anthropic SDK
 * const tools = [createAgentTool()]
 * const response = await client.messages.create({
 *   model: 'claude-sonnet-4-20250514',
 *   tools,
 *   messages: [...]
 * })
 */
export function createAgentTool(): AgentToolDefinition {
  return {
    name: 'verify_layout',
    description:
      'Verify a box.md layout renders without overflow or overlap. ' +
      'Pass box.md source code. Returns a structured report with violations ' +
      'and actionable fix suggestions. Call this after generating a layout ' +
      'to check it, then use the suggestions to fix any issues.',
    inputSchema: {
      type: 'object',
      properties: {
        boxmd: {
          type: 'string',
          description: 'The box.md source code to verify. Full document with box declarations, relations, and constraints.',
        },
      },
      required: ['boxmd'],
    },
  }
}

/**
 * Formats a verification result for inclusion in an LLM response.
 * Compact, structured, actionable.
 */
export function formatToolResponse(result: {
  valid: boolean
  violations: ReadonlyArray<{ type: string; element: string; detail: string }>
  suggestions: ReadonlyArray<string>
  timing: { totalMs: number }
}): string {
  if (result.valid) {
    return 'LAYOUT VERIFIED: No structural violations detected. Layout is clean.'
  }

  const lines: string[] = []
  lines.push(`LAYOUT ISSUES (${result.violations.length} violation(s), audit took ${result.timing.totalMs}ms):`)
  lines.push('')

  for (const v of result.violations) {
    lines.push(`[${v.type.toUpperCase()}] ${v.element}: ${v.detail}`)
  }

  if (result.suggestions.length > 0) {
    lines.push('')
    lines.push('FIX SUGGESTIONS:')
    for (const s of result.suggestions) {
      lines.push('- ' + s)
    }
  }

  return lines.join('\n')
}
