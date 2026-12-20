import { describe, it, expect } from 'vitest'
import { km, along, point, collection } from '../../src/lib/geo.js'

describe('geo helpers', () => {
  it('measures great-circle distance', () => {
    expect(km([0, 0], [0, 0])).toBe(0)
    expect(km([-122.42, 37.77], [-73.99, 40.73])).toBeCloseTo(4130, -2) // San Francisco to New York
    expect(km([179.5, 0], [-179.5, 0])).toBeCloseTo(111, 0) // across the date line, not round the world
  })
  it('finds the point part way along a line, and the line up to it', () => {
    const line = [[0, 0], [0, 1], [0, 2]]
    const half = along(line, 0.5)
    expect(half.at[1]).toBeCloseTo(1)
    expect(half.partial[0]).toEqual([0, 0])
    expect(along(line, 1).at).toEqual([0, 2])
    expect(along(line, 5).at).toEqual([0, 2]) // clamped
    expect(along([[3, 4]], 0.5)).toEqual({ at: [3, 4], partial: [[3, 4]] })
  })
  it('builds GeoJSON', () => {
    const p = point([1, 2], { id: 'x' })
    expect(p).toEqual({ type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] }, properties: { id: 'x' } })
    expect(collection([p])).toEqual({ type: 'FeatureCollection', features: [p] })
  })
})
