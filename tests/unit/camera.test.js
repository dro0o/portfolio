import { describe, it, expect } from 'vitest'
import { tripPace, destinationOf, overviewPoints, pitchFor, smooth, cameraPath, pathAt, playbackFocus, glide, LONG_ARC_KM } from '../../src/lib/camera.js'
import { extentCenter } from '../../src/lib/extent.js'

const stop = (d, lon, lat, photos = 1) => ({ d, lon, lat, photos })
const arc = (d1, d2, [lon1, lat1], [lon2, lat2], km) => ({ d1, d2, lon1, lat1, lon2, lat2, ...(km ? { km } : {}) })

describe('tripPace', () => {
  it('runs from the first day to the last', () => {
    const pace = tripPace(0, 10, [stop(2, 0, 0), stop(3, 0, 0)], [])
    expect(pace(0)).toBe(0)
    expect(pace(1)).toBe(10)
  })
  it('is steady when nothing happens', () => {
    const pace = tripPace(0, 10, [], [])
    expect(pace(0.5)).toBe(5)
  })
  it('only moves forward, and gives a busy stretch more of the animation than its share of days', () => {
    // a long quiet stretch, then four events in one day
    const pace = tripPace(0, 100, [stop(90, 0, 0), stop(90.25, 0, 0), stop(90.5, 0, 0), stop(90.75, 0, 0)], [])
    let last = -1
    for (let k = 0; k <= 1; k += 0.05) { const t = pace(k); expect(t).toBeGreaterThanOrEqual(last); last = t }
    // by days alone, day 90 would arrive at 90% of the animation; the events pull it earlier
    const at = [0, 0.2, 0.4, 0.6, 0.8, 1].find((k) => pace(k) >= 90)
    expect(at).toBeLessThan(0.9)
  })
})

describe('destinationOf', () => {
  const home = stop(0, -121.3, 38.8, 3), far = [stop(5, 28.3, -15.4, 40), stop(9, 23.1, -15.3, 10)]
  it('is null for a regional trip', () => {
    expect(destinationOf([home, stop(2, -112, 33.4)], [])).toBeNull()
  })
  it('for a far-away trip, keeps the places around the busiest stop and leaves out home', () => {
    const near = destinationOf([home, ...far], [arc(1, 2, [-121.3, 38.8], [28.3, -15.4])])
    expect(near([23.1, -15.3])).toBe(true)
    expect(near([-121.3, 38.8])).toBe(false)
    expect(overviewPoints([home, ...far], [], near)).toEqual([[28.3, -15.4], [23.1, -15.3]])
  })
  it('a regional overview frames the whole route', () => {
    expect(overviewPoints([home], [arc(1, 2, [-121.3, 38.8], [-112, 33.4])], null)).toHaveLength(3)
  })
})

describe('pitchFor', () => {
  it('tilts fully for local travel, halfway for long flights, in between otherwise', () => {
    expect(pitchFor({ west: -121.4, east: -121.3, south: 38.7, north: 38.8 })).toBe(60)
    expect(pitchFor({ west: -122, east: -70, south: 30, north: 45 })).toBe(30)
    const mid = pitchFor({ west: -122, east: -118, south: 36, north: 39 })
    expect(mid).toBeGreaterThan(30)
    expect(mid).toBeLessThan(60)
  })
})

describe('smooth', () => {
  it('keeps the length and leaves a constant alone', () => {
    const v = smooth([5, 5, 5, 5], 2)
    expect(v).toHaveLength(4)
    for (const x of v) expect(x).toBeCloseTo(5)
  })
  it('softens a step without overshooting it', () => {
    const v = smooth([0, 0, 0, 0, 10, 10, 10, 10], 1)
    expect(v[3]).toBeGreaterThan(0)
    expect(v[4]).toBeLessThan(10)
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...v)).toBeLessThanOrEqual(10)
  })
})

describe('cameraPath and pathAt', () => {
  const cameraFor = (ext) => ({ center: extentCenter(ext), zoom: 5, padding: { top: 0, bottom: 0, left: 0, right: 0 } })
  it('is null when there is nothing to look at', () => {
    expect(cameraPath({ startD: 0, endD: 10, arcs: [], stops: [], pace: (k) => k * 10 }, null, cameraFor, 20)).toBeNull()
  })
  it('follows the stops in time order and starts and ends on them', () => {
    const t = { startD: 0, endD: 100, arcs: [], stops: [stop(0, -120, 38), stop(100, -80, 38)], pace: (k) => k * 100 }
    const path = cameraPath(t, null, cameraFor, 40)
    expect(pathAt(path, 0).center[0]).toBeLessThan(-100)
    expect(pathAt(path, 1).center[0]).toBeGreaterThan(-100)
    expect(pathAt(path, 0.5).pitch).toBeGreaterThanOrEqual(30)
  })
  it('crosses the date line the short way and keeps longitudes in range', () => {
    const t = { startD: 0, endD: 100, arcs: [], stops: [stop(0, 178, 0), stop(100, -178, 0)], pace: (k) => k * 100 }
    const path = cameraPath(t, null, cameraFor, 40)
    for (let k = 0; k <= 1; k += 0.1) {
      const lon = pathAt(path, k).center[0]
      expect(lon).toBeGreaterThanOrEqual(-180)
      expect(lon).toBeLessThanOrEqual(180)
      expect(Math.abs(lon)).toBeGreaterThan(170) // never swings back across the whole globe
    }
  })
})

describe('playbackFocus', () => {
  const home = [-121.3, 38.8], zambia = [28.3, -15.4]
  const out = arc(100, 101, home, zambia, 16000)
  it('frames a long flight from about a second before it leaves', () => {
    expect(playbackFocus(100 - 140, [out], [])).toBeNull() // more than ~130 days ahead
    expect(playbackFocus(100 - 50, [out], []).long).toEqual([out])
  })
  it('after landing, looks only at what happened since', () => {
    const stops = [stop(90, ...home), stop(160, ...zambia), stop(170, 23.1, -15.3)]
    const f = playbackFocus(175, [out], stops)
    expect(f.long).toBeUndefined()
    expect(f.stops.map((s) => s.d)).toEqual([160, 170])
  })
  it('without long flights, looks at the last six months', () => {
    const stops = [stop(0, ...home), stop(300, -121.2, 38.7)]
    expect(playbackFocus(310, [], stops).stops.map((s) => s.d)).toEqual([300])
    expect(playbackFocus(800, [], stops)).toBeNull()
  })
  it('counts a flight as long by its stated distance', () => {
    expect(playbackFocus(100, [arc(100, 101, home, home, LONG_ARC_KM - 1)], [])).toBeNull()
  })
})

describe('glide', () => {
  const cur = { center: [0, 0], zoom: 2, pitch: 10 }, target = { center: [10, 10], zoom: 6, pitch: 30 }
  it('closes part of the gap each frame and none when no time passes', () => {
    const next = glide(cur, target, 500, 500)
    expect(next.zoom).toBeGreaterThan(2)
    expect(next.zoom).toBeLessThan(6)
    expect(glide(cur, target, 0, 500)).toEqual(cur)
  })
  it('goes the short way round the date line', () => {
    expect(glide({ ...cur, center: [179, 0] }, { ...target, center: [-179, 0] }, 1e9, 1).center[0]).toBeCloseTo(181)
  })
})
