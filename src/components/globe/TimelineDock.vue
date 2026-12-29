<script setup>
// Timeline: a histogram of photos (by year, or by month inside short windows), swimlanes for
// study and work, a drag-to-select window, and play, which slides that window through time.
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { ui, select, setRange, startTour } from '../../state/ui.js'
import LayerChips from './LayerChips.vue'
import { track as trackEvent } from '../../lib/analytics.js'
import { career, careerById, colorOf } from '../../lib/career.js'
import { nowEnd } from '../../lib/dates.js'
import { loadIndex, yearColor, rgb, PLAY_TRAIL_YEARS, PLAY_FADE_DAYS } from '../../lib/journeys.js'
import { reducedMotion } from '../../lib/map.js'

const emit = defineEmits(['playhead'])
const index = ref({ years: {} })
onMounted(async () => { index.value = await loadIndex() })

const thisYear = new Date().getFullYear()
const y0 = computed(() => Math.min(...career.map((c) => Math.floor(c.start ?? thisYear)), ...Object.keys(index.value.years).map(Number)))
const y1 = thisYear
// the timeline ends with the current month (exclusive), not the end of the year, so there are no empty months ahead
const END = nowEnd()
const years = computed(() => Array.from({ length: y1 - y0.value + 1 }, (_, i) => y0.value + i))
const span = computed(() => END - y0.value)
const pct = (y) => `${((y - y0.value) / span.value) * 100}%`
const width = (a, b) => `${((b - a) / span.value) * 100}%`
const photoYears = computed(() => Object.keys(index.value.years).map(Number))
const colorFor = (y) => rgb(yearColor(y, Math.min(...photoYears.value, y), Math.max(...photoYears.value, y)))

// ui.range is [from, to) in decimal years on month starts; overlaps(a, b) asks whether [a, b) touches it
const M = 1 / 12
const snap = (v) => Math.round(v * 12) / 12
const overlaps = (a, b) => !ui.range || (a < ui.range[1] - 1e-9 && b > ui.range[0] + 1e-9)

// histogram bars: one per year, split into months for years inside a window of 4 years or fewer
const detail = computed(() => ui.range && ui.range[1] - ui.range[0] <= 4)
const bars = computed(() => {
  const out = []
  for (const y of years.value) {
    const m = index.value.years[y]?.months ?? Array(12).fill(0)
    const inWin = overlaps(y, y + 1)
    if (detail.value && inWin) m.forEach((n, i) => y + i * M < END - 1e-9 && out.push({ x: y + i * M, w: M, n, y, inWin: overlaps(y + i * M, y + (i + 1) * M), key: `${y}-${i}` }))
    else out.push({ x: y, w: Math.min(1, END - y), n: m.reduce((s, v) => s + v, 0) / (detail.value ? 12 : 1), y, inWin, key: `${y}` })
  }
  const max = Math.max(1, ...out.map((b) => b.n))
  return out.map((b) => ({ ...b, h: b.n ? Math.max(6, (b.n / max) * 100) : 0 }))
})
const hasPhotos = computed(() => photoYears.value.length > 0)

// swimlanes: study and work; overlapping entries get extra rows
const lanes = computed(() => {
  const lane = (kind) => {
    const rows = []
    for (const c of career.filter((c) => c.kind === kind && c.start != null).sort((a, b) => a.start - b.start)) {
      const r = rows.find((row) => row.at(-1).end <= c.start + 0.01)
      r ? r.push(c) : rows.push([c])
    }
    return rows
  }
  // certifications get a lane once any of them has a date in resume.yml
  return [{ key: 'edu', label: 'Study', rows: lane('edu') }, { key: 'job', label: 'Work', rows: lane('job') }, { key: 'cert', label: 'Certs', rows: lane('cert') }]
    .filter((l) => l.rows.length)
})
const active = (c) => overlaps(c.start, c.end)

// drag to select a window of months; drag inside the window to move it; tap a year to choose it, tap the
// window again to clear it. Arrow keys move the window a month (with Shift, a year).
const track = ref(null)
let drag = null
const monthAt = (e) => {
  const r = track.value.getBoundingClientRect()
  const v = y0.value + ((e.clientX - r.left) / r.width) * span.value
  return Math.max(y0.value, Math.min(END - M, Math.floor(v * 12 + 1e-9) / 12))
}
// choosing years on the timeline clears a selected job, degree or certification
const clearCareerSelection = () => { if (careerById[ui.selected]) ui.selected = null; ui.trip = null }

function down(e) {
  if (e.button > 0 || e.target.closest('.lane-bar')) return
  stop()
  clearCareerSelection()
  ui.brushing = true
  const m = monthAt(e)
  const inside = ui.range && m >= ui.range[0] - 1e-9 && m < ui.range[1] - 1e-9
  drag = { from: m, moved: false, move: inside ? [...ui.range] : null }
  track.value.setPointerCapture(e.pointerId)
}
function moveP(e) {
  if (!drag) return
  const m = monthAt(e)
  if (Math.abs(m - drag.from) > 1e-9) drag.moved = true
  if (drag.move) {
    const d = Math.max(y0.value - drag.move[0], Math.min(END - drag.move[1], m - drag.from))
    setRange([snap(drag.move[0] + d), snap(drag.move[1] + d)])
  } else if (drag.moved) setRange([snap(Math.min(drag.from, m)), snap(Math.max(drag.from, m) + M)])
}
function up() {
  ui.brushing = false
  if (!drag) return
  if (!drag.moved) {
    const y = Math.floor(drag.from + 1e-9)
    setRange(drag.move ? null : [y, Math.min(y + 1, END)])
  }
  drag = null
  // one event per drag or tap that leaves a window of time in focus, e.g. { from: 2019, to: 2021 }
  if (ui.range) trackEvent('timeline', { from: Math.floor(ui.range[0] + 1e-9), to: Math.ceil(ui.range[1] - 1e-9) })
}
function keys(e) {
  const r = ui.range ?? [y1, END]
  const step = e.shiftKey ? 1 : M
  const d = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
  if (d && r[0] + d >= y0.value - 1e-9 && r[1] + d <= END + 1e-9) {
    clearCareerSelection(); setRange([snap(r[0] + d), snap(r[1] + d)]); e.preventDefault()
  }
  if (e.key === 'Escape') setRange(null)
}

// play: a window of the last year of travel rolls forward month by month (about 2.8 s a year); arcs
// draw up to the playhead and fade out as they leave the window. The timeline shows that window, and
// the years it touches are loaded and highlighted.
let raf
const rolling = ref(null) // [from, to] in decimal years while playing
function play() {
  if (ui.playing) return stop()
  trackEvent('play')
  ui.selected = null // playback drives the view; clear any selected entry or featured trip first
  ui.trip = null
  let head = ui.range && ui.range[1] < END - 1e-9 ? ui.range[0] : y0.value
  ui.playing = true
  let last = performance.now()
  const yearsPerSec = reducedMotion() ? 2 : 1 / 2.8
  const tick = (t) => {
    head += (Math.max(0, t - last) / 1000) * yearsPerSec; last = t
    if (head >= END) { resetView(); return } // the end: back to the opening view rather than dwelling on the last year
    const from = Math.max(y0.value, head - PLAY_TRAIL_YEARS)
    rolling.value = [from, head]
    setRange([Math.max(y0.value, Math.floor(from - PLAY_FADE_DAYS / 365)), Math.min(END, Math.floor(head + 0.4) + 1)]) // the years to load, a little ahead for the camera
    emit('playhead', head)
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}
// pausing or finishing leaves the window on what was showing, snapped out to whole months
// the globe button: back to how the page opens (all years, every layer, nothing selected), zoomed out and turning
function resetView() { stop(); startTour() }

function stop() {
  cancelAnimationFrame(raf)
  if (rolling.value && ui.playing) {
    const [a, b] = rolling.value
    setRange([Math.floor(a * 12 + 1e-9) / 12, Math.min(END, Math.ceil(b * 12 - 1e-9) / 12)])
  }
  rolling.value = null
  if (ui.playing) { ui.playing = false; emit('playhead', null) }
}
onBeforeUnmount(stop)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monthOf = (v) => { const t = v + 1e-6, y = Math.floor(t); return `${MONTHS[Math.min(11, Math.floor((t - y) * 12))]} ${y}` }
const whole = (v) => Math.abs(v - Math.round(v)) < 1e-6
// 2015 · 2015 – 2016 for whole years; Mar 2015 · Mar 2015 – Aug 2016 otherwise
function rangeLabel([a, b]) {
  if (whole(a) && whole(b)) return b - a < 1.5 ? `${Math.round(a)}` : `${Math.round(a)} – ${Math.round(b) - 1}`
  return b - a < M + 1e-6 ? monthOf(a) : `${monthOf(a)} – ${monthOf(b - M)}`
}
const label = computed(() => {
  if (rolling.value) return `${monthOf(rolling.value[0])} – ${monthOf(rolling.value[1])}`
  return ui.range ? rangeLabel(ui.range) : 'All years'
})
// the highlighted window: the rolling one while playing, else the chosen months
const win = computed(() => rolling.value ?? ui.range)
const ticks = computed(() => years.value.filter((y) => y % (span.value > 14 ? 5 : 2) === 0))
</script>

<template>
  <section class="dock" aria-label="Timeline">
    <div class="head">
      <button class="play" :aria-label="ui.playing ? 'Pause' : 'Play through time'" @click="play">
        <v-icon :icon="ui.playing ? 'mdi-pause' : 'mdi-play'" size="18" />
      </button>
      <span class="range-label">{{ label }}</span>
      <button v-if="ui.range" class="clear" @click="stop(); ui.trip = null; setRange(null)">Show all</button>
      <span class="hint">Drag across months to focus, or tap a year</span>
      <div class="actions">
        <LayerChips docked />
        <button class="play home" :class="{ on: ui.orbit }" :aria-pressed="ui.orbit"
          :aria-label="ui.orbit ? 'Stop orbiting' : 'Orbit the view'" :title="ui.orbit ? 'Stop orbiting' : 'Orbit the view'"
          @click="ui.orbit = !ui.orbit; ui.orbit && trackEvent('orbit')">
          <v-icon :icon="ui.orbit ? 'mdi-stop' : 'mdi-rotate-orbit'" size="18" />
        </button>
        <button class="play home" aria-label="Reset the view" title="Reset the view" @click="resetView">
          <v-icon icon="mdi-earth" size="18" />
        </button>
      </div>
    </div>

    <div ref="track" class="track" tabindex="0" role="slider" aria-label="Timeline window"
      :aria-valuemin="y0" :aria-valuemax="y1" :aria-valuetext="label"
      @pointerdown="down" @pointermove="moveP" @pointerup="up" @pointercancel="up" @keydown="keys">
      <div v-if="hasPhotos" class="hist" aria-hidden="true">
        <span class="lane-name hist-name">Travel</span>
        <div v-for="b in bars" :key="b.key" class="bar" :class="{ dim: !b.inWin }"
          :style="{ left: pct(b.x), width: `calc(${width(0, b.w)} - 1px)`, height: b.h + '%', background: colorFor(b.y) }" />
      </div>
      <div v-for="l in lanes" :key="l.key" class="lane">
        <span class="lane-name">{{ l.label }}</span>
        <div v-for="(row, i) in l.rows" :key="i" class="lane-row">
          <button v-for="c in row" :key="c.id" class="lane-bar" :class="{ off: !active(c), sel: ui.selected === c.id }"
            :style="{ left: pct(c.start), width: `calc(${width(c.start, c.end)} - 2px)`, '--c': colorOf(c.kind) }"
            :title="`${c.title} · ${c.org} · ${c.dates}`" @click="select(c.id, 'resume')">
            <span v-if="c.kind !== 'cert'">{{ c.short }}</span>
          </button>
        </div>
      </div>
      <div v-if="win" class="window" :style="{ left: pct(win[0]), width: width(win[0], win[1]) }" />
      <div class="axis" aria-hidden="true">
        <span v-for="y in ticks" :key="y" :style="{ left: pct(y) }">{{ y }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dock { position: fixed; z-index: 5; left: 452px; right: 16px; bottom: 16px; padding: 10px 14px 6px;
  background: rgba(10, 14, 24, .78); border: 1px solid rgba(255,255,255,.12); border-radius: 14px; backdrop-filter: blur(8px); color: #fff; }
.head { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; font-size: 13px; }
.play { width: 30px; height: 30px; border-radius: 50%; background: var(--brand-gradient); color: var(--on-brand); display: grid; place-items: center; }
.range-label { font-weight: 600; min-width: 80px; }
.clear { font-size: 12px; color: #8fd4ff; }
.hint { margin-left: auto; font-size: 11.5px; color: rgba(255,255,255,.45); }
.actions { display: flex; align-items: center; gap: 8px; }
.track { position: relative; touch-action: none; cursor: crosshair; user-select: none; padding-bottom: 16px; outline: none; }
.track:focus-visible { box-shadow: 0 0 0 2px #5cc7ff; border-radius: 6px; }
.hist { position: relative; height: 34px; }
.bar { position: absolute; bottom: 0; border-radius: 2px 2px 0 0; opacity: .9; transition: height .25s, opacity .25s; }
.bar.dim { opacity: .25; }
.lane { position: relative; margin-top: 4px; }
.lane-name { position: absolute; left: 0; top: 1px; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: rgba(255,255,255,.4); pointer-events: none; z-index: 1; transform: translateX(-100%); padding-right: 6px; }
.lane-row { position: relative; height: 16px; margin-top: 2px; }
.lane-bar { position: absolute; top: 0; min-width: 6px; height: 14px; border-radius: 4px; background: color-mix(in srgb, var(--c) 55%, transparent);
  border: 1px solid var(--c); overflow: hidden; font-size: 10px; line-height: 12px; color: #fff; text-align: left; padding: 0 4px; white-space: nowrap; cursor: pointer; transition: opacity .2s; }
.lane-bar span { pointer-events: none; }
.lane-bar.off { opacity: .25; }
.lane-bar.sel { box-shadow: 0 0 0 2px #fff; }
.window { position: absolute; top: 0; bottom: 16px; border: 1.5px solid rgba(255,255,255,.85); border-radius: 6px; background: rgba(255,255,255,.06); pointer-events: none; }
.hist-name { top: auto; bottom: 1px; }
.axis { position: absolute; left: 0; right: 0; bottom: 0; height: 14px; font-size: 10.5px; color: rgba(255,255,255,.5); }
.axis span { position: absolute; transform: translateX(-50%); }
@media (min-width: 761px) { .track { margin-left: 46px; } } /* room for the lane labels, TRAVEL the widest */
@media (max-width: 760px) {
  .dock { left: 8px; right: 8px; top: 12px; bottom: auto; padding: 8px 10px 4px; }
  .hint { display: none; }
  .actions { margin-left: auto; }
  .hist { height: 24px; }
  .lane-name { display: none; }
  .lane-row { height: 12px; }
  .lane-bar { height: 10px; font-size: 0; }
}
</style>
