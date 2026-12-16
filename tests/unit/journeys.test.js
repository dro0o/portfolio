import { describe, it, expect } from 'vitest'
import { yearColor, yearToDays, rgb } from '../../src/lib/journeys.js'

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
