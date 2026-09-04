import { describe, it, expect } from 'vitest'
import { serializeReport, type TelemetryReport } from './index.js'

describe('@box-system/telemetry', () => {
  it('serializeReport produces compact JSON', () => {
    const report: TelemetryReport = {
      timestamp: 1700000000000,
      viewport: { width: 1280, height: 720 },
      elements: [
        {
          id: 'root',
          boundingRect: { x: 0, y: 0, width: 1280, height: 720, top: 0, left: 0, right: 1280, bottom: 720, toJSON: () => ({}) } as DOMRectReadOnly,
          scrollWidth: 1280,
          scrollHeight: 720,
          clientWidth: 1280,
          clientHeight: 720,
          overflowX: false,
          overflowY: false,
        },
      ],
      violations: [],
      valid: true,
    }

    const json = serializeReport(report)
    const parsed = JSON.parse(json)

    expect(parsed.v).toBe(1)
    expect(parsed.ok).toBe(true)
    expect(parsed.vl).toEqual([])
    expect(parsed.el).toHaveLength(1)
    expect(parsed.el[0]!.i).toBe('root')
    expect(parsed.vp).toEqual({ width: 1280, height: 720 })
  })

  it('serializeReport encodes violations compactly', () => {
    const report: TelemetryReport = {
      timestamp: 1700000000000,
      viewport: { width: 1280, height: 720 },
      elements: [],
      violations: [
        { type: 'overflow', element: 'card', detail: 'overflows parent', metrics: { elementRect: { x: 0, y: 0, w: 200, h: 100 }, parentRect: null } },
        { type: 'overlap', element: 'a', detail: 'overlaps b', metrics: { elementRect: { x: 0, y: 0, w: 50, h: 50 }, parentRect: null } },
      ],
      valid: false,
    }

    const json = serializeReport(report)
    const parsed = JSON.parse(json)

    expect(parsed.ok).toBe(false)
    expect(parsed.vl).toHaveLength(2)
    expect(parsed.vl[0]!.t).toBe('o')
    expect(parsed.vl[0]!.e).toBe('card')
    expect(parsed.vl[1]!.t).toBe('o')
  })
})
