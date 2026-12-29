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

  it('the grip moves the sheet one height per swipe, and a tap goes to half or from half to full', async () => {
    const w = mountWithApp(InfoCard)
    const grip = w.find('.grip')
    const swipe = async (dy) => {
      await grip.trigger('pointerdown', { clientY: 400, pointerId: 1 })
      if (dy) await grip.trigger('pointermove', { clientY: 400 + dy, pointerId: 1 })
      await grip.trigger('pointerup', { clientY: 400 + dy, pointerId: 1 })
    }
    expect(ui.sheet).toBe('half')
    await swipe(-120); expect(ui.sheet).toBe('full')
    await swipe(-120); expect(ui.sheet).toBe('full') // already at the top
    await swipe(120); expect(ui.sheet).toBe('half')
    await swipe(120); expect(ui.sheet).toBe('peek')
    await swipe(120); expect(ui.sheet).toBe('peek') // already at the bottom
    await swipe(0); expect(ui.sheet).toBe('half') // tap from peek
    await swipe(0); expect(ui.sheet).toBe('full') // tap from half
    await swipe(0); expect(ui.sheet).toBe('half') // tap from full
  })

  it('choosing something brings a lowered or full sheet to half, and leaves half alone', async () => {
    mountWithApp(InfoCard)
    for (const from of ['peek', 'full', 'half']) {
      ui.selected = null; ui.sheet = from
      await nextTick()
      ui.selected = 'glacier-social'
      await nextTick()
      expect(ui.sheet).toBe('half')
    }
    ui.sheet = 'peek'; ui.selected = null
    await nextTick()
    expect(ui.sheet).toBe('peek') // clearing a choice doesn't move it
  })

  it('credits the basemap at its foot', () => {
    const credit = mountWithApp(InfoCard).find('.credit')
    expect(credit.text()).toContain('OpenStreetMap contributors')
    expect(credit.find('a[href="https://www.openstreetmap.org/copyright"]').exists()).toBe(true)
  })
})
