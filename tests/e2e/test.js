// Shared Playwright setup: an offline basemap, the synthetic journey fixture, no remote requests,
// and a failing test whenever the page throws. The site under test is a normal production build (the
// very one CI deploys), so the basemap and the journey files are swapped in at their real addresses.
import { test as base, expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import YAML from 'yaml'

const journeys = fileURLToPath(new URL('./fixtures/journeys/', import.meta.url))
const styleUrl = YAML.parse(readFileSync(fileURLToPath(new URL('../../content/site.yml', import.meta.url)), 'utf8')).map.style
// a background plus one small GeoJSON shape: GeoJSON is processed in MapLibre's worker, so the worker has
// to load for the page to work (see 'the map tile worker loads' in app.spec.js)
const style = {
  version: 8,
  sources: { land: { type: 'geojson', data: { type: 'Polygon', coordinates: [[[-10, -10], [10, -10], [10, 10], [-10, 10], [-10, -10]]] } } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#0d1a2b' } },
    { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#16283d' } },
  ],
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort()) // fonts, tiles, remote images
    await page.route(styleUrl, (r) => r.fulfill({ json: style }))
    await page.route('**/data/journeys/*', (r) =>
      r.fulfill({ path: journeys + new URL(r.request().url()).pathname.split('/').pop() }))
    await use(page)
    expect(errors, 'uncaught page errors').toEqual([])
  },
})

export { expect }
