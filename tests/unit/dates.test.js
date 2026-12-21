import { describe, it, expect } from 'vitest'
import { parseRange, formatRange, duration, spanOf, formatted, nowEnd } from '../../src/lib/dates.js'

describe('parseRange', () => {
  it('reads month-year ranges', () => {
    expect(parseRange('Jul 2020 - Mar 2026')).toEqual({ start: { y: 2020, m: 6 }, end: { y: 2026, m: 2 } })
  })
  it('reads year-only ranges and Present', () => {
    expect(parseRange('2017 - May 2020').start).toEqual({ y: 2017, m: null })
    expect(parseRange('Nov 2026 - Present').end.present).toBe(true)
  })
  it('accepts en/em dashes and "to"', () => {
    expect(parseRange('Jan 2020 – Feb 2020')).not.toBeNull()
    expect(parseRange('Jan 2020 to Feb 2020')).not.toBeNull()
  })
  it('returns null for anything that is not a range', () => {
    expect(parseRange('2015')).toBeNull()
    expect(parseRange('')).toBeNull()
    expect(parseRange(undefined)).toBeNull()
    expect(parseRange('Foo 2020 - Bar 2021')).toBeNull()
  })
})

describe('duration', () => {
  it('formats months like LinkedIn', () => {
    expect(duration(1)).toBe('1 mo')
    expect(duration(12)).toBe('1 yr')
    expect(duration(13)).toBe('1 yr 1 mo')
    expect(duration(69)).toBe('5 yrs 9 mos')
    expect(duration(0)).toBe('')
  })
})

describe('formatRange', () => {
  it('counts both end months', () => {
    expect(formatRange('Jul 2020 - Feb 2026')).toEqual({ range: 'Jul 2020 – Feb 2026', duration: '5 yrs 8 mos' })
  })
  it('has no duration when a side is year-only', () => {
    expect(formatRange('2007 - Dec 2011')).toEqual({ range: '2007 – Dec 2011', duration: '' })
  })
  it('passes other text through', () => {
    expect(formatRange('Jun 2026')).toEqual({ range: 'Jun 2026', duration: '' })
  })
  it('formatted joins range and duration', () => {
    expect(formatted('Jan 2020 - Dec 2020')).toBe('Jan 2020 – Dec 2020 · 1 yr')
  })
})

describe('spanOf', () => {
  it('covers several roles', () => {
    expect(spanOf(['Feb 2016 - Jan 2017', 'May 2013 - Jan 2016']).range).toBe('May 2013 – Jan 2017')
  })
  it('keeps Present as the end', () => {
    expect(spanOf(['Mar 2026 - Oct 2026', 'Nov 2026 - Present']).range).toMatch(/– Present$/)
  })
})

describe('nowEnd', () => {
  it('is the end of the current month in decimal years', () => {
    expect(nowEnd(new Date(2026, 11, 20))).toBe(2027)
    expect(nowEnd(new Date(2027, 0, 1))).toBeCloseTo(2027 + 1 / 12)
    expect(nowEnd(new Date(2027, 5, 30))).toBeCloseTo(2027.5)
  })
})
