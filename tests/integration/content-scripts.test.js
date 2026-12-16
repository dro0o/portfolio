import { describe, it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'

const root = new URL('../../', import.meta.url)

describe('content tooling', () => {
  it('npm run check:content passes on the real content', () => {
    const out = execFileSync(process.execPath, ['scripts/check-content.mjs'], { cwd: root, encoding: 'utf8' })
    expect(out).toMatch(/content ok/)
  })

  it('every region file is a valid GeoJSON polygon feature', () => {
    const dir = new URL('content/regions/', root)
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.geojson'))) {
      const g = JSON.parse(readFileSync(new URL(f, dir)))
      expect(g.type, f).toBe('Feature')
      expect(['Polygon', 'MultiPolygon'], f).toContain(g.geometry.type)
      const polys = g.geometry.type === 'Polygon' ? [g.geometry.coordinates] : g.geometry.coordinates
      for (const ring of polys.flat()) {
        expect(ring.length, f).toBeGreaterThanOrEqual(4)
        expect(ring[0], `${f} ring closed`).toEqual(ring.at(-1))
        for (const [x, y] of ring) expect(Math.abs(x) <= 180 && Math.abs(y) <= 90, f).toBe(true)
      }
    }
  })
})
