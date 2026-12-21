// @vitest-environment happy-dom
// The page that ties the card, timeline and globe to the URL. The globe itself needs WebGL, so it and the
// other map pieces are stubbed; the browser tests cover them.
import { describe, it, expect, beforeEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import GlobePage from '../../src/pages/GlobePage.vue'
import content from '../../src/content/index.js'
import { ui } from '../../src/state/ui.js'
import { mountWithApp, resetUi } from './helpers.js'

const stubs = { StarSky: true, GlobeStage: true, LayerChips: true, TimelineDock: true, InfoCard: true }
async function open(path) {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: GlobePage, meta: { tab: 'about' } },
    { path: '/who', component: GlobePage, meta: { tab: 'about' } },
    { path: '/projects', component: GlobePage, meta: { tab: 'projects' } },
    { path: '/resume', component: GlobePage, meta: { tab: 'resume' } },
  ] })
  await router.push(path)
  await router.isReady()
  const w = mountWithApp({ template: '<router-view />' }, { global: { plugins: [router], stubs } })
  await flushPromises()
  return { w, router }
}

describe('Globe page and the URL', () => {
  beforeEach(resetUi)

  it('a deep link opens the tab and selects the item, and sets the title', async () => {
    await open('/projects#glacier-social')
    expect(ui.tab).toBe('projects')
    expect(ui.selected).toBe('glacier-social')
    expect(document.title).toBe(`Projects · ${content.site.title}`)
  })

  it('the URL follows the card: tab as the path, selection as the hash', async () => {
    const { router } = await open('/')
    ui.tab = 'resume'
    ui.selected = 'job-x'
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/resume#job-x')
    ui.selected = null
    ui.tab = 'about'
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/')
    expect(document.title).toBe(content.site.title)
  })

  it('/who stays /who when the page opens', async () => {
    const { router } = await open('/who')
    expect(ui.tab).toBe('about')
    expect(router.currentRoute.value.path).toBe('/who')
  })

  it('coming back to About from another tab goes to the bare site, even from /who', async () => {
    const { router } = await open('/who')
    ui.tab = 'projects'
    await flushPromises()
    ui.tab = 'about'
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/')
  })
})
