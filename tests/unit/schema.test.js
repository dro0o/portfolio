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
    expect(errorsFor((r) => r.projects[0].tech.push('cobol'))).toMatch(/unknown tech "cobol"/)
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
  it('defaults a trip to zooming out at the end, unless overview: false', () => {
    const r = raw()
    r.about.trips[0].overview = false
    delete r.about.trips[1].overview
    const trips = loadContent(r).content.about.trips
    expect(trips[0].overview).toBe(false)
    expect(trips[1].overview).toBe(true)
    expect(errorsFor((x) => { x.about.trips[0].overview = 'no' })).not.toBe('')
  })
  it('checks media paths when a file checker is given', () => {
    const { errors } = loadContent(raw(), () => false)
    expect(errors.join('\n')).toMatch(/file not found in public\//)
  })
})
