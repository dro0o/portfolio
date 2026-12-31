// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import AboutPanel from '../../src/components/card/AboutPanel.vue'
import { ui } from '../../src/state/ui.js'
import content from '../../src/content/index.js'
import { mountWithApp, resetUi } from './helpers.js'

describe('About panel trips', () => {
  beforeEach(() => { resetUi(); ui.trip = null; ui.tripRun = 0 })

  it('lists the featured trips with their years', () => {
    const w = mountWithApp(AboutPanel)
    const buttons = w.findAll('.trip')
    expect(buttons).toHaveLength(content.about.trips.length)
    expect(buttons[0].text()).toContain('2012')
    expect(w.findAll('.trip').some((b) => b.text().includes('2017–18'))).toBe(true)
  })

  it('plays a trip, replays it, and stops', async () => {
    const w = mountWithApp(AboutPanel)
    ui.selected = 'glacier-social'
    await w.findAll('.trip')[1].trigger('click')
    expect(ui.trip).toBe(content.about.trips[1].id)
    expect(ui.selected).toBeNull()
    await nextTick()
    expect(w.find('.trip-summary').text()).toContain(content.about.trips[1].summary.slice(0, 20))
    expect(w.findAll('.trip-item')[1].find('.trip-summary').exists()).toBe(true) // right under its button
    expect(w.findAll('.trip-summary')).toHaveLength(1)
    const run = ui.tripRun
    await w.findAll('.trip')[1].trigger('click')
    expect(ui.tripRun).toBe(run + 1)
    await w.find('.trip-stop').trigger('click')
    expect(ui.trip).toBeNull()
  })
})
