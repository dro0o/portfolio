// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { flushPromises } from '@vue/test-utils'
import TimelineDock from '../../src/components/globe/TimelineDock.vue'
import { ui } from '../../src/state/ui.js'
import { mountWithApp, resetUi } from './helpers.js'
import { career } from '../../src/lib/career.js'

const index = JSON.parse(readFileSync('tests/e2e/fixtures/journeys/index.json', 'utf8'))
vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => index })))

describe('Timeline dock', () => {
  beforeEach(resetUi)

  it('shows study, work and certification lanes, work on one line', async () => {
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    const lanes = w.findAll('.lane')
    expect(lanes.map((l) => l.find('.lane-name').text())).toEqual(['Study', 'Work', 'Certs'])
    expect(lanes[1].findAll('.lane-row')).toHaveLength(1)
    expect(lanes[2].findAll('.lane-row')).toHaveLength(1)
  })

  it('draws a histogram bar for each year', async () => {
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    expect(w.findAll('.bar').length).toBeGreaterThan(10)
    expect(w.findAll('.bar').filter((b) => !b.attributes('style').includes('height: 0%')).length).toBe(Object.keys(index.years).length)
  })

  it('labels work bars but leaves certification bars blank', async () => {
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    const [, work, certs] = w.findAll('.lane')
    expect(work.text()).toContain('BAH')
    expect(certs.findAll('.lane-bar').every((b) => b.text() === '')).toBe(true)
  })

  it('selects a career entry from its bar', async () => {
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    await w.find('.lane-bar').trigger('click')
    expect(ui.selected).not.toBeNull()
    expect(ui.tab).toBe('resume')
  })

  it('play clears the selection and pausing stops', async () => {
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    ui.selected = 'glacier-social'
    await w.find('.play').trigger('click')
    expect(ui.selected).toBeNull()
    expect(ui.playing).toBe(true)
    await w.find('.play').trigger('click')
    expect(ui.playing).toBe(false)
  })

  it('Show all clears a range', async () => {
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    ui.range = [2015, 2017]
    await flushPromises()
    expect(w.find('.range-label').text()).toBe('2015 – 2016')
    await w.find('.clear').trigger('click')
    expect(ui.range).toBeNull()
  })
})

describe('Timeline dock and selection', () => {
  beforeEach(resetUi)

  it('choosing years clears a selected job but keeps a selected project', async () => {
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    const track = w.find('.track')
    track.element.setPointerCapture = () => {}
    track.element.getBoundingClientRect = () => ({ left: 0, width: 1000, top: 0, height: 100 })
    ui.selected = 'glacier-social'
    await track.trigger('pointerdown', { clientX: 500, button: 0, pointerId: 1 })
    await track.trigger('pointerup', { clientX: 500, pointerId: 1 })
    expect(ui.selected).toBe('glacier-social')
    ui.selected = career.find((c) => c.kind === 'job').id
    await track.trigger('pointerdown', { clientX: 600, button: 0, pointerId: 1 })
    expect(ui.selected).toBeNull()
    expect(ui.brushing).toBe(true)
    await track.trigger('pointerup', { clientX: 600, pointerId: 1 })
    expect(ui.brushing).toBe(false)
    expect(ui.range).not.toBeNull()
  })
})

describe('Timeline dock months', () => {
  beforeEach(resetUi)

  const setup = async () => {
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    const track = w.find('.track')
    track.element.setPointerCapture = () => {}
    track.element.getBoundingClientRect = () => ({ left: 0, width: 1000, top: 0, height: 100 })
    return { w, track }
  }

  it('labels whole years and months', async () => {
    const { w } = await setup()
    ui.range = [2015, 2016]
    await flushPromises()
    expect(w.find('.range-label').text()).toBe('2015')
    ui.range = [2015 + 2 / 12, 2016 + 8 / 12]
    await flushPromises()
    expect(w.find('.range-label').text()).toBe('Mar 2015 – Aug 2016')
    ui.range = [2023 + 2 / 12, 2023 + 3 / 12]
    await flushPromises()
    expect(w.find('.range-label').text()).toBe('Mar 2023')
  })

  it('a drag snaps to whole months and a tap picks the whole year', async () => {
    const { track } = await setup()
    await track.trigger('pointerdown', { clientX: 400, button: 0, pointerId: 1 })
    await track.trigger('pointermove', { clientX: 470, pointerId: 1 })
    await track.trigger('pointerup', { clientX: 470, pointerId: 1 })
    const [a, b] = ui.range
    for (const v of [a, b]) expect(Math.abs(v * 12 - Math.round(v * 12))).toBeLessThan(1e-6)
    expect(b).toBeGreaterThan(a)
    ui.range = null
    await track.trigger('pointerdown', { clientX: 600, button: 0, pointerId: 1 })
    await track.trigger('pointerup', { clientX: 600, pointerId: 1 })
    expect(ui.range[1] - ui.range[0]).toBe(1)
    expect(Number.isInteger(ui.range[0])).toBe(true)
  })

  it('arrow keys move the window a month, or a year with Shift', async () => {
    const { track } = await setup()
    ui.range = [2015, 2016]
    await track.trigger('keydown', { key: 'ArrowRight' })
    expect(ui.range[0]).toBeCloseTo(2015 + 1 / 12)
    await track.trigger('keydown', { key: 'ArrowRight', shiftKey: true })
    expect(ui.range[0]).toBeCloseTo(2016 + 1 / 12)
  })
})

describe('Timeline dock reset button', () => {
  beforeEach(resetUi)

  it('the orbit button turns the orbit on and off, and resetting ends it', async () => {
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    await w.find('button[aria-label="Orbit the view"]').trigger('click')
    expect(ui.orbit).toBe(true)
    expect(w.find('button[aria-label="Stop orbiting"]').attributes('aria-pressed')).toBe('true')
    await w.find('button[aria-label="Stop orbiting"]').trigger('click')
    expect(ui.orbit).toBe(false)
    ui.orbit = true
    await w.find('button[aria-label="Reset the view"]').trigger('click')
    expect(ui.orbit).toBe(false)
  })

  it('puts the page back the way it opens and starts the globe turning', async () => {
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    ui.range = [2012, 2013]; ui.selected = 'leidos'; ui.trip = 'zambia-2012'; ui.layers.career = false
    const before = ui.tour
    await w.find('button[aria-label="Reset the view"]').trigger('click')
    expect(ui.range).toBeNull()
    expect(ui.selected).toBeNull()
    expect(ui.trip).toBeNull()
    expect(ui.layers.career).toBe(true)
    expect(ui.tour).toBe(before + 1)
  })

  it('ends at the current month: the window cannot move past it', async () => {
    const { nowEnd } = await import('../../src/lib/dates.js')
    const w = mountWithApp(TimelineDock)
    await flushPromises()
    const track = w.find('[aria-valuemax]')
    await track.trigger('keydown', { key: 'ArrowRight' })
    expect(ui.range).toBeNull()
    await track.trigger('keydown', { key: 'ArrowLeft' })
    expect(ui.range[1]).toBeCloseTo(nowEnd() - 1 / 12)
  })
})
