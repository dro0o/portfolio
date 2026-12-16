// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest'
import router from '../../src/router.js'

const record = (path) => router.getRoutes().find((r) => r.path === path)

describe('routes', () => {
  it('opens the card on the matching tab', () => {
    expect(router.resolve('/').meta.tab).toBe('about')
    expect(router.resolve('/who').meta.tab).toBe('about')
    expect(router.resolve('/projects#glacier-social').meta.tab).toBe('projects')
    expect(router.resolve('/resume').meta.tab).toBe('resume')
  })

  it('sends old /map links to the selection', () => {
    const go = record('/map').redirect
    expect(go({ query: { focus: 'project:fifa-governance' } })).toEqual({ path: '/', hash: '#fifa-governance' })
    expect(go({ query: {} })).toEqual({ path: '/', hash: '' })
  })
})
