// The CloudFront Function that routes requests to the private bucket (infra/terraform/functions/routes.js).
// It's plain CloudFront JavaScript with no exports, so it's loaded as text and its handler pulled out.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const code = readFileSync('infra/terraform/functions/routes.js', 'utf8')
const handler = new Function(`${code}; return handler`)()
const run = (uri) => handler({ request: { uri, method: 'GET', querystring: {}, headers: {} } })

describe('CloudFront routes function', () => {
  it('serves a folder its index.html', () => {
    expect(run('/').uri).toBe('/index.html')
    expect(run('/spatialanalysis/').uri).toBe('/spatialanalysis/index.html')
  })
  it('serves the app for app routes', () => {
    for (const path of ['/projects', '/resume', '/who', '/map']) expect(run(path).uri).toBe('/index.html')
  })
  it('leaves files alone', () => {
    for (const path of ['/media/img/poster/portfolioPoster.png', '/data/journeys/index.json', '/assets/index-abc.js', '/spatialanalysis/app.js'])
      expect(run(path).uri).toBe(path)
  })
  it('sends the demo folder without a slash to the folder', () => {
    const r = run('/spatialanalysis')
    expect(r.statusCode).toBe(301)
    expect(r.headers.location.value).toBe('/spatialanalysis/')
  })
})
