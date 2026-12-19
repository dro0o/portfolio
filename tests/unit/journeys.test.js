import { describe, it, expect, vi } from 'vitest'
import { yearColor, yearToDays, dateToDays, monthOfDate, rgb, loadYear } from '../../src/lib/journeys.js'

describe('yearColor', () => {
  it('runs dusky violet (oldest) to lavender (newest)', () => {
    expect(yearColor(2010, 2010, 2020)).toEqual([94, 91, 184])
    expect(yearColor(2020, 2010, 2020)).toEqual([184, 168, 255])
  })
  it('clamps outside the span and handles a single year', () => {
    expect(yearColor(1990, 2010, 2020)).toEqual(yearColor(2010, 2010, 2020))
    expect(yearColor(2015, 2015, 2015)).toEqual([184, 168, 255])
  })
  it('formats as css', () => expect(rgb([1, 2, 3])).toBe('rgb(1,2,3)'))
})

describe('yearToDays', () => {
  it('counts days since 2000 (small numbers for deck.gl float32)', () => {
    expect(yearToDays(2000)).toBe(0)
    expect(yearToDays(2001)).toBe(366) // 2000 was a leap year
    expect(yearToDays(2001.5)).toBe(366 + 181) // Jul 1, 2001: halfway through the year's months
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

describe('month starts', () => {
  it('yearToDays is exact at month starts', () => {
    expect(yearToDays(2016 + 2 / 12)).toBeCloseTo(dateToDays('2016-03-01'), 6)
    expect(yearToDays(2017)).toBeCloseTo(dateToDays('2017-01-01'), 6)
    expect(yearToDays(2016 + 11 / 12)).toBeCloseTo(dateToDays('2016-12-01'), 6)
  })
  it('monthOfDate gives the month start as a decimal year', () => {
    expect(monthOfDate('2023-03-04')).toBeCloseTo(2023 + 2 / 12)
    expect(monthOfDate('2018-01-15')).toBe(2018)
  })
})
