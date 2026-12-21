// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import InfoCard from '../../src/components/card/InfoCard.vue'
import { ui } from '../../src/state/ui.js'
import { mountWithApp, resetUi } from './helpers.js'

describe('Info card', () => {
  beforeEach(resetUi)

  it('switches tabs and shows the matching panel', async () => {
    const w = mountWithApp(InfoCard)
    expect(w.find('.tab.on').text()).toContain('About')
    await w.findAll('.tab').find((t) => t.text().includes('Resume')).trigger('click')
    expect(ui.tab).toBe('resume')
    await nextTick()
    expect(w.text()).toContain('Certifications')
  })

  it('choosing About clears the selection (the URL goes back to the bare site); other tabs keep it', async () => {
    const w = mountWithApp(InfoCard)
    ui.tab = 'projects'; ui.selected = 'glacier-social'
    await nextTick()
    await w.findAll('.tab').find((t) => t.text().includes('Resume')).trigger('click')
    expect(ui.selected).toBe('glacier-social')
    await w.findAll('.tab').find((t) => t.text().includes('About')).trigger('click')
    expect(ui.tab).toBe('about')
    expect(ui.selected).toBeNull()
  })

  it('the grip toggles the sheet on a tap, and a swipe opens or closes it', async () => {
    const w = mountWithApp(InfoCard)
    const grip = w.find('.grip')
    await grip.trigger('pointerdown', { clientY: 500, pointerId: 1 })
    await grip.trigger('pointerup', { clientY: 500, pointerId: 1 })
    expect(ui.sheetOpen).toBe(true) // tap
    await grip.trigger('pointerdown', { clientY: 300, pointerId: 1 })
    await grip.trigger('pointermove', { clientY: 420, pointerId: 1 })
    await grip.trigger('pointerup', { clientY: 420, pointerId: 1 })
    expect(ui.sheetOpen).toBe(false) // swipe down
    await grip.trigger('pointerdown', { clientY: 600, pointerId: 1 })
    await grip.trigger('pointermove', { clientY: 480, pointerId: 1 })
    await grip.trigger('pointerup', { clientY: 480, pointerId: 1 })
    expect(ui.sheetOpen).toBe(true) // swipe up
  })

  it('credits the basemap at its foot', () => {
    const credit = mountWithApp(InfoCard).find('.credit')
    expect(credit.text()).toContain('OpenStreetMap contributors')
    expect(credit.find('a[href="https://www.openstreetmap.org/copyright"]').exists()).toBe(true)
  })
})
