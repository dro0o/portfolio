import { describe, it, expect } from 'vitest'
import { lonLatExtent, extentCenter, zoomForExtent } from '../../src/lib/extent.js'

describe('lonLatExtent', () => {
  it('bounds ordinary points', () => {
    expect(lonLatExtent([[-121.3, 38.8], [-77.2, 38.9], [-80.4, 37.2]])).toEqual({ west: -121.3, east: -77.2, south: 37.2, north: 38.9 })
  })
  it('takes the short way across the Pacific', () => {
    const e = lonLatExtent([[-121.3, 38.8], [139.7, 35.7], [127.7, 26.2]])
    expect(e.west).toBe(127.7)
    expect(e.east).toBeCloseTo(238.7) // -121.3 + 360
    expect(extentCenter(e)[0]).toBeCloseTo(-176.8)
  })
  it('handles one point and none', () => {
    expect(lonLatExtent([[10, 20]])).toEqual({ west: 10, east: 10, south: 20, north: 20 })
    expect(lonLatExtent([])).toBeNull()
  })
})

describe('zoomForExtent', () => {
  it('zooms in on a small area and out on a large one', () => {
    const state = zoomForExtent({ west: -80.5, east: -77, south: 37, north: 39 }, 900, 600)
    const country = zoomForExtent({ west: -122, east: -77, south: 30, north: 45 }, 900, 600)
    expect(state).toBeGreaterThan(country)
    expect(country).toBeGreaterThan(1.5)
  })
  it('fits the extent: the span in pixels at that zoom is no wider than the box', () => {
    const e = { west: -122, east: -77, south: 30, north: 45 }
    const z = zoomForExtent(e, 900, 600)
    expect(((e.east - e.west) / 360) * 512 * 2 ** z).toBeLessThanOrEqual(900.01)
  })
  it('respects the limits', () => {
    expect(zoomForExtent({ west: 0, east: 0, south: 0, north: 0 }, 900, 600, { maxZoom: 7 })).toBe(7)
    expect(zoomForExtent({ west: -180, east: 180, south: -60, north: 70 }, 900, 600, { minZoom: 1.9 })).toBe(1.9)
  })
})
