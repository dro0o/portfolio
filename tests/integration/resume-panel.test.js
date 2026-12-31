// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import ResumePanel from '../../src/components/card/ResumePanel.vue'
import { ui } from '../../src/state/ui.js'
import content from '../../src/content/index.js'
import { mountWithApp, resetUi } from './helpers.js'

describe('Resume panel', () => {
  beforeEach(resetUi)

  it('renders every job, degree and certification', () => {
    const w = mountWithApp(ResumePanel)
    const text = w.text()
    for (const x of content.resume.experience) expect(text).toContain(x.role)
    for (const e of content.resume.education) expect(text).toContain(e.degree)
    for (const c of content.resume.certifications) expect(text).toContain(c.name)
  })

  it('leads with experience', () => {
    const titles = mountWithApp(ResumePanel).findAll('.section-title').map((t) => t.text())
    expect(titles).toEqual(['Experience', 'Education', 'Certifications', 'Technical Skills'])
  })

  it("records a school's link as a resume link, without selecting the entry", async () => {
    const umami = { track: vi.fn() }
    vi.stubGlobal('umami', umami)
    const w = mountWithApp(ResumePanel)
    const school = content.resume.education.find((e) => e.url)
    const link = w.find(`a[aria-label="${school.school}"]`)
    link.element.addEventListener('click', (e) => e.preventDefault()) // stay on the page
    await link.trigger('click')
    expect(umami.track).toHaveBeenCalledWith('resume-link', { kind: 'school', to: school.school })
    expect(umami.track).not.toHaveBeenCalledWith('select', expect.anything())
    vi.unstubAllGlobals()
  })

  it('selects an entry with a location when it is clicked anywhere', async () => {
    const w = mountWithApp(ResumePanel)
    const entry = w.findAll('.geo').find((e) => e.text().includes('Quevera'))
    await entry.find('.bullets').trigger('click')
    expect(ui.selected).toMatch(/^job-quevera/)
    await nextTick()
    expect(entry.classes()).toContain('sel')
    await entry.trigger('click') // a second click deselects
    expect(ui.selected).toBeNull()
  })

  it('lets links inside an entry open instead of selecting it', async () => {
    const w = mountWithApp(ResumePanel)
    const entry = w.findAll('.geo').find((e) => e.find('a').exists())
    const link = entry.find('a')
    link.element.addEventListener('click', (e) => e.preventDefault()) // don't let the test browser navigate
    await link.trigger('click')
    expect(ui.selected).toBeNull()
  })

  it('marks location entries as keyboard buttons, and only those', () => {
    const w = mountWithApp(ResumePanel)
    for (const e of w.findAll('.geo')) expect(e.attributes('role')).toBe('button')
    expect(w.findAll('.entry:not(.geo)').every((e) => e.attributes('role') === undefined)).toBe(true)
  })

  it('formats certification dates', () => {
    expect(mountWithApp(ResumePanel).text()).toContain('Nov 2025 – May 2026')
  })
})
