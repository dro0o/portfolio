import { describe, it, expect } from 'vitest'
import { career, careerById, activeIn, colorOf, KIND_COLOR, initials } from '../../src/lib/career.js'
import content from '../../src/content/index.js'

describe('career entries', () => {
  it('has one entry per job, degree and certification', () => {
    const { experience, education, certifications } = content.resume
    expect(career).toHaveLength(experience.length + education.length + certifications.length)
  })

  it('gives every entry a unique id', () => {
    expect(Object.keys(careerById)).toHaveLength(career.length)
  })

  it('colors the current job like every other job', () => {
    const now = career.find((c) => c.present)
    expect(now.kind).toBe('job')
    expect(colorOf(now.kind)).toBe(KIND_COLOR.job)
  })

  it('places dated certifications on the timeline', () => {
    for (const c of career.filter((c) => c.kind === 'cert' && c.src.date)) {
      expect(c.start, c.title).not.toBeNull()
      expect(c.end).toBeGreaterThan(c.start)
    }
  })

  it('uses short labels when the resume gives one', () => {
    expect(career.filter((c) => c.org === 'Booz Allen Hamilton').every((c) => c.short === 'BAH')).toBe(true)
  })

  it('never overlaps two jobs, so the work row stays one line', () => {
    const jobs = career.filter((c) => c.kind === 'job' && c.start != null).sort((a, b) => a.start - b.start)
    for (let i = 1; i < jobs.length; i++)
      expect(jobs[i].start, `${jobs[i - 1].org} -> ${jobs[i].org}`).toBeGreaterThanOrEqual(jobs[i - 1].end - 1e-9)
  })

  it('finds what was active in a window of years', () => {
    const in2014 = activeIn(2014, 2014).map((c) => c.org)
    expect(in2014).toContain('SAIC')
    expect(in2014).not.toContain('Terradepth')
  })
})

describe('initials', () => {
  it('skips small words', () => {
    expect(initials('University of Wisconsin at Madison')).toBe('UWM')
  })
})

describe('career ids', () => {
  it('are URL-friendly: words joined by single dashes, at most 80 characters, ending in a word', () => {
    for (const c of career) {
      expect(c.id, c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(c.id.length).toBeLessThanOrEqual(80)
    }
  })
})
