// @vitest-environment happy-dom
// The app shell: the page normally, a clear error banner instead when /content has problems.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mountWithApp } from './helpers.js'

afterEach(() => { vi.resetModules(); vi.doUnmock('../../src/content/index.js') })

describe('App shell', () => {
  it('shows the page when the content is valid', async () => {
    const { default: App } = await import('../../src/App.vue')
    const w = mountWithApp(App, { global: { stubs: { RouterView: { template: '<main class="page" />' } } } })
    expect(w.find('.page').exists()).toBe(true)
    expect(w.text()).not.toContain('Content problem')
  })

  it('shows the content errors instead of the page', async () => {
    vi.doMock('../../src/content/index.js', () => ({ contentErrors: ['projects.yml: unknown tech "cobol"'], default: {} }))
    const { default: App } = await import('../../src/App.vue')
    const w = mountWithApp(App, { global: { stubs: { RouterView: { template: '<main class="page" />' } } } })
    expect(w.text()).toContain('Content problem in /content')
    expect(w.text()).toContain('unknown tech "cobol"')
    expect(w.find('.page').exists()).toBe(false)
  })
})
