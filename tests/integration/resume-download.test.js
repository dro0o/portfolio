// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import ResumeDownload from '../../src/components/ResumeDownload.vue'
import { mountWithApp } from './helpers.js'

const dialog = () => document.getElementById('resume-download').closest('.v-overlay__content')
const input = () => dialog().querySelector('input[type="password"]')
const error = () => document.getElementById('resume-download-error').textContent
async function openAndSubmit(w, password) {
  await w.find('button').trigger('click')
  await flushPromises()
  if (password != null) {
    input().value = password
    input().dispatchEvent(new Event('input'))
  }
  dialog().querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))
  await flushPromises()
  await new Promise((r) => setTimeout(r, 0))
  await flushPromises()
}

describe('Resume download', () => {
  let w
  // Vuetify's dialog measures the viewport, which happy-dom doesn't provide
  const viewport = () => vi.stubGlobal('visualViewport', { width: 1024, height: 768, scale: 1, offsetTop: 0, offsetLeft: 0, addEventListener() {}, removeEventListener() {} })
  beforeEach(() => { document.body.innerHTML = ''; viewport() })
  afterEach(() => { w?.unmount(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('asks for the password before sending anything', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    w = mountWithApp(ResumeDownload, { attachTo: document.body })
    await openAndSubmit(w, '')
    expect(error()).toMatch(/Enter the password/)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('posts the password with its body hash, and says so when it is wrong', async () => {
    const fetch = vi.fn(async () => ({ ok: false, status: 401 }))
    vi.stubGlobal('fetch', fetch)
    w = mountWithApp(ResumeDownload, { attachTo: document.body })
    await openAndSubmit(w, 'nope')
    const [url, req] = fetch.mock.calls[0]
    expect(url).toBe('/api/resume')
    expect(req.method).toBe('POST')
    expect(JSON.parse(req.body)).toEqual({ password: 'nope' })
    expect(req.headers['x-amz-content-sha256']).toMatch(/^[0-9a-f]{64}$/)
    expect(error()).toMatch(/didn't work/)
  })

  it('saves the PDF when the password matches', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, blob: async () => new Blob(['%PDF']) })))
    const create = vi.fn(() => 'blob:resume')
    URL.createObjectURL = create
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    w = mountWithApp(ResumeDownload, { attachTo: document.body })
    await openAndSubmit(w, 'right')
    expect(create).toHaveBeenCalled()
    expect(click).toHaveBeenCalled()
    expect(error()).toBe('')
  })

  it('records opening the box and how each attempt went (never the password)', async () => {
    const umami = { track: vi.fn() }
    vi.stubGlobal('umami', umami)
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401 })))
    w = mountWithApp(ResumeDownload, { attachTo: document.body })
    await openAndSubmit(w, 'nope')
    expect(umami.track.mock.calls).toEqual([['resume-open', undefined], ['resume-download', { result: 'wrong-password' }]])
    expect(JSON.stringify(umami.track.mock.calls)).not.toContain('nope')
  })

  it('shows an icon button on the Resume tab whose label opens out on hover', () => {
    w = mountWithApp(ResumeDownload)
    const b = w.find('button.pdf')
    expect(b.attributes('aria-label')).toBe('Download PDF Resume')
    expect(b.find('.label').text()).toBe('Resume Download')
  })
})
