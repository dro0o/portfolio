// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import ProjectsPanel from '../../src/components/card/ProjectsPanel.vue'
import { ui } from '../../src/state/ui.js'
import content from '../../src/content/index.js'
import { mountWithApp, resetUi } from './helpers.js'

describe('Projects panel', () => {
  beforeEach(resetUi)

  it('lists every project with its poster', () => {
    const w = mountWithApp(ProjectsPanel)
    expect(w.findAll('.proj')).toHaveLength(content.projects.length)
    expect(w.findAll('.thumb').length).toBeGreaterThan(0)
  })

  it('labels global projects', () => {
    const text = mountWithApp(ProjectsPanel).text()
    expect(text).toContain('Global · prototyped in the Bay Area')
    expect(text).toContain('Global · FIFA HQ, Zürich')
  })

  it('expands the selected project with links, dates and tech icons', async () => {
    const w = mountWithApp(ProjectsPanel)
    await w.find('#p-california-wildfire .row').trigger('click')
    expect(ui.selected).toBe('california-wildfire')
    const open = w.find('#p-california-wildfire')
    expect(open.find('.dates').text()).toBe('May 2026 – Jun 2026')
    expect(open.findAll('.tech-icon').length).toBe(content.projects.find((p) => p.id === 'california-wildfire').tech.length)
    expect(open.find('a[href*="github.com/dro0o/berkeley-capstone"]').exists()).toBe(true)
  })
})
