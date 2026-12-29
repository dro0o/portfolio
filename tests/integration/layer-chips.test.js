// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import LayerChips from '../../src/components/globe/LayerChips.vue'
import { ui } from '../../src/state/ui.js'
import { mountWithApp, resetUi } from './helpers.js'

describe('Layer chips', () => {
  beforeEach(resetUi)

  it('toggle their layers', async () => {
    const w = mountWithApp(LayerChips)
    const travel = w.findAll('.chip').find((c) => c.text().includes('Travels'))
    await travel.trigger('click')
    expect(ui.layers.journeys).toBe(false)
    expect(travel.attributes('aria-pressed')).toBe('false')
    await travel.trigger('click')
    expect(ui.layers.journeys).toBe(true)
  })

  it('record which layer was turned on or off', async () => {
    const umami = { track: vi.fn() }
    vi.stubGlobal('umami', umami)
    const w = mountWithApp(LayerChips)
    await w.findAll('.chip').find((c) => c.text().includes('Travels')).trigger('click')
    expect(umami.track).toHaveBeenCalledWith('layer', { layer: 'journeys', on: false })
    vi.unstubAllGlobals()
  })

  it('docked on a phone, fold open, stay open while used, and close on a tap elsewhere or Escape', async () => {
    const w = mountWithApp(LayerChips, { props: { docked: true }, attachTo: document.body })
    const fold = w.find('.fold')
    await fold.trigger('click')
    expect(w.find('.chips').classes()).toContain('open')
    w.find('.chip').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(w.find('.chips').classes()).toContain('open') // a tap inside keeps it open
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()
    expect(w.find('.chips').classes()).not.toContain('open')
    await fold.trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(w.find('.chips').classes()).not.toContain('open')
    w.unmount()
  })
})
