// Shared Playwright setup: an offline basemap, the synthetic journey fixture, no remote requests,
// and a failing test whenever the page throws.
import { test as base, expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const journeys = fileURLToPath(new URL('./fixtures/journeys/', import.meta.url))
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
    await page.route('**/__e2e/style.json', (r) => r.fulfill({ json: style }))
    await page.route('**/__e2e/journeys/*', (r) =>
      r.fulfill({ path: journeys + new URL(r.request().url()).pathname.split('/').pop() }))
    await use(page)
    expect(errors, 'uncaught page errors').toEqual([])
  },
})

export { expect }
