// @vitest-environment happy-dom
// Project preview videos play only while on screen, and show a still for reduced motion or no video.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import LoopVideo from '../../src/components/LoopVideo.vue'

let observers
beforeEach(() => {
  observers = []
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb) { this.cb = cb; this.observe = vi.fn(); this.disconnect = vi.fn(); observers.push(this) }
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('LoopVideo', () => {
  it('plays while on screen, pauses off screen, and stops watching when removed', () => {
    const w = mount(LoopVideo, { props: { src: '/v.mp4', poster: '/p.png', label: 'Demo' } })
    const video = w.find('video')
    expect(video.attributes('aria-label')).toBe('Demo')
    const [io] = observers
    io.cb([{ isIntersecting: true }])
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled()
    io.cb([{ isIntersecting: false }])
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
    w.unmount()
    expect(io.disconnect).toHaveBeenCalled()
  })

  it('shows the poster as a still image when there is no video', () => {
    const w = mount(LoopVideo, { props: { poster: '/p.png', label: 'Demo' } })
    expect(w.find('img').attributes('src')).toBe('/p.png')
    expect(w.find('video').exists()).toBe(false)
    expect(observers).toHaveLength(0)
  })

  it('shows the still when the visitor prefers reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const w = mount(LoopVideo, { props: { src: '/v.mp4', poster: '/p.png', label: 'Demo' } })
    expect(w.find('img').exists()).toBe(true)
  })
})
