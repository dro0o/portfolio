// The CloudFront Function on the Umami tracking paths (infra/terraform/functions/viewer-ip.js), loaded
// as text like cloudfront-routes.test.js.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const code = readFileSync('infra/terraform/functions/viewer-ip.js', 'utf8')
const handler = new Function(`${code}; return handler`)()

// Headers CloudFront doesn't let functions add: setting one fails every request with a 502
// (docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-function-restrictions-all.html)
const disallowed = [/^connection$/, /^expect$/, /^keep-alive$/, /^proxy-/, /^trailer$/, /^upgrade$/, /^x-accel-/, /^x-amz-cf-/,
  /^x-amzn-/, /^x-cache$/, /^x-edge-/, /^x-forwarded-proto$/, /^x-real-ip$/, /^cloudfront-viewer-cert-pem$/, /^client-cert/]

describe('CloudFront viewer-ip function', () => {
  const run = (ip, headers = {}) => handler({ viewer: { ip }, request: { uri: '/t/e', method: 'POST', headers } })

  it("passes the visitor's address on as x-viewer-ip", () => {
    const r = run('2001:db8::7')
    expect(r.headers['x-viewer-ip'].value).toBe('2001:db8::7')
    expect(r.uri).toBe('/t/e')
  })
  it('replaces an address the visitor sent', () => {
    expect(run('198.51.100.4', { 'x-viewer-ip': { value: '10.0.0.1' } }).headers['x-viewer-ip'].value).toBe('198.51.100.4')
  })
  it('only adds headers CloudFront allows functions to add', () => {
    for (const name of Object.keys(run('198.51.100.4').headers)) for (const re of disallowed) expect(name).not.toMatch(re)
  })
})
