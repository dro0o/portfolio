import { describe, it, expect, vi } from 'vitest'
import { yearColor, yearToDays, rgb, loadYear } from '../../src/lib/journeys.js'

describe('yearColor', () => {
  it('runs violet (oldest) to amber (newest)', () => {
    expect(yearColor(2010, 2010, 2020)).toEqual([142, 108, 255])
    expect(yearColor(2020, 2010, 2020)).toEqual([255, 179, 71])
  })
  it('clamps outside the span and handles a single year', () => {
    expect(yearColor(1990, 2010, 2020)).toEqual(yearColor(2010, 2010, 2020))
    expect(yearColor(2015, 2015, 2015)).toEqual([255, 179, 71])
  })
  it('formats as css', () => expect(rgb([1, 2, 3])).toBe('rgb(1,2,3)'))
})

describe('yearToDays', () => {
  it('counts days since 2000 (small numbers for deck.gl float32)', () => {
    expect(yearToDays(2000)).toBe(0)
    expect(yearToDays(2001)).toBe(366) // 2000 was a leap year
    expect(yearToDays(2001.5)).toBeCloseTo(366 + 182.6, 0)
  })
})

describe('loadYear', () => {
  it('reads whole-day times (format 2) and seconds (format 1) onto the same scale', async () => {
    const day = { time_unit: 'day', arcs: [{ time1: 1, time2: 4 }], stops: [{ time: 10 }] }
    const sec = { arcs: [{ time1: 86400, time2: 4 * 86400 }], stops: [{ time: 10 * 86400 }] }
    const hour = { time_unit: 'hour', arcs: [{ time1: 24, time2: 96 }], stops: [{ time: 240 }] }
    vi.stubGlobal('fetch', vi.fn(async (u) => ({ ok: true, json: async () => (u.endsWith('2020.json') ? day : u.endsWith('2022.json') ? hour : sec) })))
    const a = await loadYear(2020, { file: '2020.json' })
    const b = await loadYear(2021, { file: '2021.json' })
    expect(a.arcs[0].d2 - a.arcs[0].d1).toBe(3)
    expect(a.stops[0].d).toBe(yearToDays(2020) + 10)
    expect(b.arcs[0].d2 - b.arcs[0].d1).toBe(3)
    expect(b.stops[0].d).toBe(yearToDays(2021) + 10)
    const c = await loadYear(2022, { file: '2022.json' })
    expect(c.arcs[0].d2 - c.arcs[0].d1).toBe(3)
    expect(c.stops[0].d).toBe(yearToDays(2022) + 10)
    vi.unstubAllGlobals()
  })
})
