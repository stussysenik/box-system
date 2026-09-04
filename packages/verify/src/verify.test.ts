import { describe, it, expect } from 'vitest'
import { compileBox } from '@box-system/core'
import { generateSuggestions } from './suggestions.js'
import { createAgentTool, formatToolResponse } from './agent-tool.js'

describe('@box-system/verify', () => {
  it('generateSuggestions produces actionable fixes for overflow', () => {
    const violations = [
      { type: 'overflow' as const, element: 'sidebar', detail: 'overflows by 20px' },
    ]
    const doc = compileBox(`
      box root { size: 100vw x 100vh }
      box sidebar { size: 250px x auto }
      root -> right sidebar
    `).document

    const suggestions = generateSuggestions(violations, doc)
    expect(suggestions.length).toBeGreaterThan(0)
    expect(suggestions[0]).toContain('sidebar')
  })

  it('createAgentTool returns a valid tool definition', () => {
    const tool = createAgentTool()
    expect(tool.name).toBe('verify_layout')
    expect(tool.inputSchema.properties).toHaveProperty('boxmd')
    expect(tool.inputSchema.required).toContain('boxmd')
  })

  it('formatToolResponse formats valid result compactly', () => {
    const response = formatToolResponse({
      valid: true,
      violations: [],
      suggestions: [],
      timing: { totalMs: 1.5 },
    })
    expect(response).toContain('VERIFIED')
  })

  it('formatToolResponse lists violations and suggestions', () => {
    const response = formatToolResponse({
      valid: false,
      violations: [
        { type: 'overflow', element: 'card', detail: 'overflows parent' },
      ],
      suggestions: ['Reduce card width'],
      timing: { totalMs: 2.1 },
    })
    expect(response).toContain('OVERFLOW')
    expect(response).toContain('card')
    expect(response).toContain('Reduce card width')
  })
})
