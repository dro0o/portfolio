// @vitest-environment happy-dom
// src/lib/analytics.js: the Umami script only on the live site, and events that never break the page.
import { describe, it, expect, afterEach, vi } from 'vitest'
import { startAnalytics, track, trackingChoice, showNote } from '../../src/lib/analytics.js'
import content from '../../src/content/index.js'

const at = (hostname) => ({ hostname })
// a head that isn't on the page, so the script added to it is never fetched
const doc = { createElement: (tag) => document.createElement(tag), head: document.createElement('div') }
const script = () => doc.head.querySelector('script[data-website-id]')

describe('analytics', () => {
  afterEach(() => { script()?.remove(); vi.unstubAllGlobals() })

  it('adds nothing away from the live site', () => {
    for (const host of ['localhost', '127.0.0.1', 'staging.pittman.dev']) expect(startAnalytics(at(host), doc)).toBe(false)
    expect(script()).toBeNull()
  })

  it.runIf(content.site.analytics)('adds the script on the live site, posting back through the site', () => {
    expect(startAnalytics(at('pittman.dev'), doc, null)).toBe(true)
    const s = script()
    expect(s.getAttribute('src')).toBe(content.site.analytics.script)
    expect(s.dataset.websiteId).toBe(content.site.analytics.website_id)
    expect(s.dataset.hostUrl).toBe('https://pittman.dev')
    expect(s.dataset.domains).toBe('pittman.dev')
    expect(s.defer).toBe(true)
  })

  it.runIf(content.site.analytics)('adds nothing in a browser opted out with ?notrack', () => {
    const storage = { getItem: (k) => (k === 'umami.disabled' ? '1' : null) }
    expect(startAnalytics(at('pittman.dev'), doc, storage)).toBe(false)
    expect(script()).toBeNull()
  })

  it('?notrack sets the flag Umami honors, ?track clears it, and both leave the address clean', () => {
    const data = new Map()
    const storage = { setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k), getItem: (k) => data.get(k) ?? null }
    const history = { state: { s: 1 }, replaceState: vi.fn() }
    const loc = (search, pathname = '/projects', hash = '#glacier-social') => ({ search, pathname, hash })

    expect(trackingChoice(loc('?notrack'), history, storage)).toMatch(/won't be counted/)
    expect(data.get('umami.disabled')).toBe('1')
    expect(history.replaceState).toHaveBeenLastCalledWith({ s: 1 }, '', '/projects#glacier-social')

    expect(trackingChoice(loc('?utm_source=linkedin&track', '/'), history, storage)).toMatch(/counted again/)
    expect(data.has('umami.disabled')).toBe(false)
    expect(history.replaceState).toHaveBeenLastCalledWith({ s: 1 }, '', '/?utm_source=linkedin#glacier-social')

    history.replaceState.mockClear()
    expect(trackingChoice(loc('?utm_source=github'), history, storage)).toBeNull()
    expect(history.replaceState).not.toHaveBeenCalled()
  })

  it('still cleans the address when the browser refuses storage', () => {
    const storage = { setItem: () => { throw new Error('private mode') } }
    const history = { state: null, replaceState: vi.fn() }
    expect(trackingChoice({ search: '?notrack', pathname: '/', hash: '' }, history, storage)).toBeTruthy()
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/')
  })

  it('shows a confirming note that goes away by itself', () => {
    vi.useFakeTimers()
    showNote('done')
    expect(document.querySelector('.site-note').textContent).toBe('done')
    vi.advanceTimersByTime(4000)
    expect(document.querySelector('.site-note')).toBeNull()
    vi.useRealTimers()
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
