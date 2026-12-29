// The CloudFront Function on the Umami tracking paths (infra/terraform/functions/viewer-ip.js), loaded
// as text like cloudfront-routes.test.js.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const code = readFileSync('infra/terraform/functions/viewer-ip.js', 'utf8')
const handler = new Function(`${code}; return handler`)()

describe('CloudFront viewer-ip function', () => {
  it("passes the visitor's address on as x-real-ip", () => {
    const r = handler({ viewer: { ip: '2001:db8::7' }, request: { uri: '/t/e', method: 'POST', headers: {} } })
    expect(r.headers['x-real-ip'].value).toBe('2001:db8::7')
    expect(r.uri).toBe('/t/e')
  })
  it('replaces an address the visitor sent', () => {
    const r = handler({ viewer: { ip: '198.51.100.4' }, request: { uri: '/t/e', headers: { 'x-real-ip': { value: '10.0.0.1' } } } })
    expect(r.headers['x-real-ip'].value).toBe('198.51.100.4')
  })
})
