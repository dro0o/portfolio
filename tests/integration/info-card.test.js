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

  it('About resets to how the page opens and starts the globe tour', async () => {
    const w = mountWithApp(InfoCard)
    ui.tab = 'resume'; ui.selected = 'leidos'; ui.trip = 'zambia-2012'; ui.range = [2012, 2012]; ui.layers.career = false
    const before = ui.tour
    await w.findAll('.tab').find((t) => t.text().includes('About')).trigger('click')
    expect(ui.tab).toBe('about')
    expect(ui.tour).toBe(before + 1)
    expect(ui.selected).toBe(null)
    expect(ui.trip).toBe(null)
    expect(ui.range).toBe(null)
    expect(ui.layers.career).toBe(true)
  })

  it('credits the basemap at its foot', () => {
    const credit = mountWithApp(InfoCard).find('.credit')
    expect(credit.text()).toContain('OpenStreetMap contributors')
    expect(credit.find('a[href="https://www.openstreetmap.org/copyright"]').exists()).toBe(true)
  })
})
