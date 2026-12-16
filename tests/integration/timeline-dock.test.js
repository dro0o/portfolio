// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { flushPromises } from '@vue/test-utils'
import TimelineDock from '../../src/components/globe/TimelineDock.vue'
import { ui } from '../../src/state/ui.js'
import { mountWithApp, resetUi } from './helpers.js'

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
    ui.range = [2015, 2016]
    await flushPromises()
    expect(w.find('.range-label').text()).toBe('2015 – 2016')
    await w.find('.clear').trigger('click')
    expect(ui.range).toBeNull()
  })
})
