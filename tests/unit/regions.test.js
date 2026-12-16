import { describe, it, expect } from 'vitest'
import { regionFeatures, regionById, smallRegionPins, placeLabel, projectById } from '../../src/lib/regions.js'
import content from '../../src/content/index.js'

describe('project regions', () => {
  it('draws every project that has a location and a region', () => {
    const expected = content.projects.filter((p) => p.location && p.region).map((p) => p.id).sort()
    expect(regionFeatures.map((f) => f.id).sort()).toEqual(expected)
  })

  it('orders largest first so small regions draw on top', () => {
    const areas = regionFeatures.map((f) => f.properties.area)
    expect([...areas].sort((a, b) => b - a)).toEqual(areas)
  })

  it('frames Africa on the mainland, not out to Cabo Verde', () => {
    const [[west]] = regionById['african-corruption'].bbox
    expect(west).toBeGreaterThan(-20)
  })

  it('pins only global projects with a tiny region (Zürich)', () => {
    expect(smallRegionPins.features.map((f) => f.properties.id)).toEqual(['fifa-governance'])
  })
})

describe('placeLabel', () => {
  it('prefixes global projects', () => {
    expect(placeLabel(projectById['croo-mobile'])).toBe('Global · prototyped in the Bay Area')
  })
  it('uses the plain label otherwise', () => {
    expect(placeLabel(projectById['glacier-social'])).toBe('Glacier National Park')
  })
})
