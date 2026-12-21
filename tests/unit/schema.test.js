import { describe, it, expect } from 'vitest'
import { loadContent } from '../../src/content/schema.js'
import site from '../../content/site.yml'
import about from '../../content/about.yml'
import tech from '../../content/tech.yml'
import projects from '../../content/projects.yml'
import resume from '../../content/resume.yml'

const clone = (v) => JSON.parse(JSON.stringify(v))
const regions = Object.fromEntries(
  Object.keys(import.meta.glob('../../content/regions/*.geojson')).map((p) => [p.split('/').pop().replace('.geojson', ''), {}]),
)
const raw = () => ({ site: clone(site), about: clone(about), tech: clone(tech), projects: clone(projects),
  resume: clone(resume), journeys: {}, regions, footprints: ['fifa-members'] })
const errorsFor = (mutate) => { const r = raw(); mutate(r); return loadContent(r).errors.join('\n') }

describe('content schema', () => {
  it('accepts the real content', () => {
    expect(loadContent(raw()).errors).toEqual([])
  })
  it('rejects an unknown tech key', () => {
    expect(errorsFor((r) => r.projects.find((p) => p.id === 'glacier-social').tech.push('cobol'))).toMatch(/unknown tech "cobol"/)
    expect(errorsFor((r) => { r.projects[0].tech = [['vue'], ['cobol']] })).toMatch(/unknown tech "cobol"/)
  })
  it('keeps tech rows for the card and a flat list of every key', () => {
    const r = raw()
    r.projects[0].hidden = false
    r.projects[0].tech = [['vue', 'vite'], ['aws']]
    const p = loadContent(r).content.projects[0]
    expect(p.techRows).toEqual([['vue', 'vite'], ['aws']])
    expect(p.tech).toEqual(['vue', 'vite', 'aws'])
    const flat = loadContent(raw()).content.projects.find((x) => x.id === 'glacier-social')
    expect(flat.techRows).toEqual([flat.tech])
  })
  it('leaves hidden projects out, without checking their media, but still checks the rest', () => {
    const r = raw()
    r.projects[0].hidden = true
    r.projects[0].media = { video: '/media/video/not-made-yet.mp4' }
    const { content, errors } = loadContent(r, (path) => !path.includes('not-made-yet'))
    expect(content.projects.find((p) => p.id === r.projects[0].id)).toBeUndefined()
    expect(errors.join('\n')).not.toMatch(/not-made-yet/)
    expect(errorsFor((x) => { x.projects[0].hidden = true; x.projects[0].region = { geojson: 'atlantis' } })).toMatch(/atlantis/)
  })
  it('rejects a region file that does not exist', () => {
    expect(errorsFor((r) => { r.projects[0].region = { geojson: 'atlantis' } })).toMatch(/no content\/regions\/atlantis.geojson/)
  })
  it('requires a location for a region', () => {
    expect(errorsFor((r) => { delete r.projects[0].location })).toMatch(/region needs a location/)
  })
  it('rejects a missing footprint and an unknown scope', () => {
    expect(errorsFor((r) => { r.projects[0].footprint = { geojson: 'nope' } })).toMatch(/content\/footprints\/nope/)
    expect(errorsFor((r) => { r.projects[0].scope = 'galactic' })).toMatch(/scope/)
  })
  it('rejects bad coordinates and duplicate ids', () => {
    expect(errorsFor((r) => { r.projects[1].id = r.projects[0].id })).toMatch(/duplicate id/)
    expect(errorsFor((r) => { r.projects[0].location.center = [500, 0] })).not.toBe('')
  })
  it('validates featured trip dates', () => {
    expect(errorsFor((r) => { r.about.trips[0].start = '2012/02/01' })).toMatch(/YYYY-MM-DD/)
    expect(errorsFor((r) => { r.about.trips[0].end = '2011-01-01' })).toMatch(/start must not be after end/)
  })
  it('checks media paths when a file checker is given', () => {
    const { errors } = loadContent(raw(), () => false)
    expect(errors.join('\n')).toMatch(/file not found in public\//)
  })
})

describe('footprints', () => {
  it('load on demand, and an unknown one is null', async () => {
    const { loadFootprint } = await import('../../src/content/index.js')
    const fifa = await loadFootprint('fifa-members')
    expect(fifa?.type).toMatch(/Feature/)
    expect(await loadFootprint('atlantis')).toBeNull()
  })
})
