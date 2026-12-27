// Shared Playwright setup: an offline basemap, the synthetic journey fixture, no remote requests,
// and a failing test whenever the page throws. The site under test is a normal production build (the
// very one CI deploys), so the basemap and the journey files are swapped in at their real addresses.
import { test as base, expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import YAML from 'yaml'

const journeys = fileURLToPath(new URL('./fixtures/journeys/', import.meta.url))
const styleUrl = YAML.parse(readFileSync(fileURLToPath(new URL('../../content/site.yml', import.meta.url)), 'utf8')).map.style
const style = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#0d1a2b' } }],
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
