// @vitest-environment happy-dom
// src/lib/analytics.js: the Umami script only on the live site, and events that never break the page.
import { describe, it, expect, afterEach, vi } from 'vitest'
import { startAnalytics, track } from '../../src/lib/analytics.js'
import content from '../../src/content/index.js'

const at = (hostname) => ({ hostname })
const script = () => document.head.querySelector('script[data-website-id]')

describe('analytics', () => {
  afterEach(() => { script()?.remove(); vi.unstubAllGlobals() })

  it('adds nothing away from the live site', () => {
    for (const host of ['localhost', '127.0.0.1', 'staging.pittman.dev']) expect(startAnalytics(at(host))).toBe(false)
    expect(script()).toBeNull()
  })

  it.runIf(content.site.analytics)('adds the script on the live site, posting back through the site', () => {
    expect(startAnalytics(at('pittman.dev'))).toBe(true)
    const s = script()
    expect(s.getAttribute('src')).toBe(content.site.analytics.script)
    expect(s.dataset.websiteId).toBe(content.site.analytics.website_id)
    expect(s.dataset.hostUrl).toBe('https://pittman.dev')
    expect(s.dataset.domains).toBe('pittman.dev')
    expect(s.defer).toBe(true)
  })

  it('passes events to Umami when it is loaded', () => {
    const umami = { track: vi.fn() }
    vi.stubGlobal('umami', umami)
    track('contact', { type: 'email' })
    expect(umami.track).toHaveBeenCalledWith('contact', { type: 'email' })
  })

  it('does nothing when Umami is missing or blocked', () => {
    expect(() => track('contact')).not.toThrow()
    vi.stubGlobal('umami', { track: () => { throw new Error('blocked') } })
    expect(() => track('contact')).not.toThrow()
  })
})
