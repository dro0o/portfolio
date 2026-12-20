<script setup>
// The globe: MapLibre (globe projection) draws regions, career pins and photo stops;
// deck.gl (interleaved MapLibreOverlay) draws the animated photo-journey arcs.
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { MapLibreOverlay } from '@deck.gl/maplibre'
import { createMap, maplibregl, point, collection, reducedMotion, webglSupported, km } from '../../lib/map.js'
import { regionFeatures, regionById, projectById, smallRegionPins } from '../../lib/regions.js'
import content, { loadFootprint } from '../../content/index.js'
import { career, careerById, activeIn, colorOf, PROJECT_COLOR, PROJECT_LINE } from '../../lib/career.js'
import { loadIndex, loadYear, yearColor, yearToDays, dateToDays, monthOfDate, PLAY_TRAIL_YEARS, PLAY_FADE_DAYS } from '../../lib/journeys.js'
import AnimatedArcLayer from './AnimatedArcLayer.js'
import { lonLatExtent, extentCenter, zoomForExtent } from '../../lib/extent.js'
import { ui, select, setRange } from '../../state/ui.js'

const props = defineProps({ playhead: { type: Number, default: null } }) // decimal year while playing
const el = ref(null)
const failed = ref(!webglSupported())
let map, overlay, popup, spin, resizeObs
let index = { years: {} }, yearSpan = [2000, 2000]
let journeyData = { arcs: [], stops: [] }

const careerPins = collection(career.filter((c) => c.location).map((c) =>
  point(c.location.center, { id: c.id, kind: c.kind, remote: c.remote, hollow: c.remote && c.kind !== 'cert', title: c.title, org: c.org, label: c.location.label, color: colorOf(c.kind) })))

// the timeline window as [from, to) in decimal years (month starts); every year when nothing is chosen
function windowSpan() {
  if (ui.range) return ui.range
  const ys = Object.keys(index.years).map(Number)
  const all = [Math.min(1990, ...career.map((c) => Math.floor(c.start ?? 9999))), new Date().getFullYear() + 1]
  if (ys.length) all[0] = Math.min(all[0], ...ys)
  return all
}

async function refreshJourneys() {
  const [a, b] = windowSpan()
  const parts = await Promise.all(Object.entries(index.years)
    .filter(([y]) => +y >= Math.floor(a) && +y < b)
    .map(([y, meta]) => loadYear(+y, meta)))
  // only travel inside the window, to the month: an arc that crosses its edge is kept
  const [from, to] = [yearToDays(a), yearToDays(b)]
  journeyData = {
    arcs: parts.flatMap((p) => p?.arcs ?? []).filter((x) => x.d2 >= from && x.d1 < to).sort((x, y) => x.d1 - y.d1),
    stops: parts.flatMap((p) => p?.stops ?? []).filter((s) => s.d >= from && s.d < to),
  }
  if (trip) return // a featured trip owns the arcs and stops while it is shown
  playStops = null
  if (props.playhead == null) setStops(journeyData.stops)
  renderArcs()
}

function setStops(stops) {
  map?.getSource('stops')?.setData(collection(stops.map((s) =>
    point([s.lon, s.lat], { place: s.place, photos: s.photos, year: s.year, color: `rgb(${yearColor(s.year, ...yearSpan).join(',')})` }))))
}

// ── Featured trips (About tab): replay one trip's arcs in order, framed to its extent ──────────────
const tripById = Object.fromEntries((content.about?.trips ?? []).map((t) => [t.id, t]))
let trip = null // { startD, endD, head, arcs, stops, shown, raf }

async function startTrip() {
  cancelAnimationFrame(trip?.raf)
  const t = tripById[ui.trip]
  if (!t || !map) {
    trip = null
    if (map) { setStops(journeyData.stops); renderArcs() }
    return
  }
  trip = { pending: true }
  const [y0, y1] = [+t.start.slice(0, 4), +t.end.slice(0, 4)]
  const months = [monthOfDate(t.start), monthOfDate(t.end) + 1 / 12] // the timeline shows the trip's months
  if (ui.range?.join() !== months.join()) setRange(months)
  const parts = await Promise.all(Object.entries(index.years)
    .filter(([y]) => +y >= y0 && +y <= y1).map(([y, meta]) => loadYear(+y, meta)))
  if (tripById[ui.trip] !== t) return // another trip was chosen meanwhile
  const startD = dateToDays(t.start), endD = dateToDays(t.end) + 1
  // arcs that touch the trip window; the flight out and home are clipped to it so they animate in time
  const arcs = parts.flatMap((p) => p?.arcs ?? [])
    .filter((a) => a.d2 >= startD && a.d1 < endD)
    .map((a) => ({ ...a, d1: Math.max(a.d1, startD), d2: Math.min(Math.max(a.d2, startD), endD) }))
    .sort((a, b) => a.d1 - b.d1)
  const stops = parts.flatMap((p) => p?.stops ?? []).filter((s) => s.d >= startD && s.d < endD)
  trip = { startD, endD, head: startD, arcs, stops, shown: -1, raf: 0 }

  const near = destinationOf(stops, arcs)
  trip.overview = tripOverview(stops, arcs, near)
  trip.animate = trip.follow = !reducedMotion() // follow ends if you take hold of the map; drawing goes on
  stopSpin()

  // every trip draws in about 10 seconds (all at once with reduced motion). Time runs by events as much
  // as by days, so a three-month stay doesn't idle while a busy weekend rushes past. The camera rides a
  // path worked out up front, so it glides; it first eases onto the start of that path, then settles on
  // the whole trip (for a far-away trip, the area travelled in that country).
  const ms = 10000, lead = trip.animate ? 1200 : 0, t0 = performance.now() + lead
  trip.pace = tripPace(startD, endD, stops, arcs)
  trip.path = trip.follow ? cameraPath(near) : null
  if (trip.path) map.easeTo({ ...pathAt(trip.path, 0), duration: lead })
  else if (trip.overview) map.jumpTo(trip.overview)
  const step = (now) => {
    if (!trip?.arcs) return
    const k = trip.animate ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1
    trip.head = trip.pace(k)
    const visible = trip.stops.filter((s) => s.d <= trip.head)
    if (visible.length !== trip.shown) { trip.shown = visible.length; setStops(visible) }
    renderArcs()
    if (trip.follow && trip.path && now >= t0) map.jumpTo(pathAt(trip.path, k))
    if (k < 1) trip.raf = requestAnimationFrame(step)
    else if (trip.follow && trip.overview) map.easeTo({ ...trip.overview, duration: 1800 })
  }
  trip.raf = requestAnimationFrame(step)
}

// Map animation progress (0..1) to trip time: half by calendar days, half by events (stops, departures,
// arrivals), each event getting an equal share. Returns k -> days since 2000.
function tripPace(startD, endD, stops, arcs) {
  const times = [...new Set([startD, endD, ...stops.map((s) => s.d), ...arcs.flatMap((a) => [a.d1, a.d2])])]
    .filter((t) => t >= startD && t <= endD).sort((a, b) => a - b)
  if (times.length < 2) return (k) => startD + (endD - startD) * k
  const span = endD - startD, n = times.length - 1
  const cum = [0]
  for (let i = 1; i < times.length; i++) cum.push(cum[i - 1] + 0.5 / n + (0.5 * (times[i] - times[i - 1])) / span)
  return (k) => {
    const x = k * cum.at(-1)
    let i = 1
    while (i < cum.length - 1 && cum[i] < x) i++
    const f = (x - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)
    return times[i - 1] + (times[i] - times[i - 1]) * Math.min(1, Math.max(0, f))
  }
}

// A far-away trip (spanning more than 90° of longitude or 60° of latitude) is about where it went: the
// stops within 2,500 km of the one with the most photos, which leaves out home and the flights there.
// Returns a test for "at the destination", or null for a regional trip (CA to PA to AZ).
function destinationOf(stops, arcs) {
  const route = [...stops.map((s) => [s.lon, s.lat]), ...arcs.flatMap((a) => [[a.lon1, a.lat1], [a.lon2, a.lat2]])]
  if (!route.length || !stops.length) return null
  const ext = lonLatExtent(route)
  if (ext.east - ext.west <= 90 && ext.north - ext.south <= 60) return null
  const hub = stops.reduce((m, s) => (s.photos > m.photos ? s : m))
  return ([lon, lat]) => km([hub.lon, hub.lat], [lon, lat]) <= 2500
}

// The whole trip in view: the route when it is regional; for a far-away trip, the destination, with the
// flights in and out arcing in from off screen.
function tripOverview(stops, arcs, near) {
  const route = [...stops.map((s) => [s.lon, s.lat]), ...arcs.flatMap((a) => [[a.lon1, a.lat1], [a.lon2, a.lat2]])]
  const pts = near ? stops.map((s) => [s.lon, s.lat]).filter(near) : route
  if (!pts.length) return null
  const ext = lonLatExtent(pts)
  return { ...cameraFor(ext, 0.3), pitch: pitchFor(ext) }
}

// Tilt the trip camera for a better view of the arcs: halfway (30°) when the view spans long flights,
// fully (60°) for local travel, easing between the two from about 1,500 km down to 150 km across.
function pitchFor(ext) {
  const across = km([ext.west, ext.south], [ext.east, ext.north])
  const f = Math.min(1, Math.max(0, Math.log(1500 / Math.max(1, across)) / Math.log(10)))
  return 30 + 30 * f
}

function cameraFor(ext, margin = 0, maxZoom = 7.5) {
  const pad = cardPadding(), w = el.value?.clientWidth ?? 1200, h = el.value?.clientHeight ?? 800
  const z = zoomForExtent(ext, w - pad.left - pad.right, h - pad.top - pad.bottom, { maxZoom }) - margin
  return { center: extentCenter(ext), zoom: Math.max(globeZoom(), z), padding: pad }
}

// The camera's route through a trip, sampled over the animation: at each moment, the arcs in flight and
// the stops near the playhead (about 8% of the trip, at least a day), never closer than regional. On a
// far-away trip only points at the destination count, so the globe never pulls back for the flights.
// Moments with nothing to look at hold the last view (before the first, the first), and the whole path
// is smoothed over about a second so the camera glides between legs instead of lurching.
function cameraPath(near) {
  const { startD, endD, arcs, stops, pace } = trip
  const w = Math.max(1, (endD - startD) * 0.08), N = 200
  const views = []
  for (let i = 0; i <= N; i++) {
    const head = pace(i / N), pts = []
    for (const a of arcs) if (a.d1 <= head + w && a.d2 >= head - w) pts.push([a.lon1, a.lat1], [a.lon2, a.lat2])
    for (const s of stops) if (Math.abs(s.d - head) <= w) pts.push([s.lon, s.lat])
    const here = near ? pts.filter(near) : pts
    const ext = here.length ? lonLatExtent(here) : null
    views.push(ext ? { ...cameraFor(ext, 0.4, 6), pitch: pitchFor(ext) } : null)
  }
  const first = views.find(Boolean)
  if (!first) return null
  let held = first
  const cams = views.map((v) => (held = v ?? held))
  const lon = [cams[0].center[0]] // unwrapped, so smoothing never goes the long way round
  for (let i = 1; i <= N; i++) lon.push(lon[i - 1] + ((((cams[i].center[0] - lon[i - 1]) % 360) + 540) % 360) - 180)
  const sigma = N / 10 // about one second of the ten
  return { lon: smooth(lon, sigma), lat: smooth(cams.map((c) => c.center[1]), sigma),
    zoom: smooth(cams.map((c) => c.zoom), sigma), pitch: smooth(cams.map((c) => c.pitch), sigma), padding: first.padding }
}

function smooth(v, sigma) {
  const r = Math.ceil(sigma * 3)
  return v.map((_, i) => {
    let sum = 0, weight = 0
    for (let j = -r; j <= r; j++) {
      const x = Math.exp(-(j * j) / (2 * sigma * sigma))
      sum += v[Math.min(v.length - 1, Math.max(0, i + j))] * x
      weight += x
    }
    return sum / weight
  })
}

function pathAt(path, k) {
  const x = k * (path.lon.length - 1), i = Math.min(path.lon.length - 2, Math.floor(x)), f = x - i
  const at = (v) => v[i] + (v[i + 1] - v[i]) * f
  return { center: [((at(path.lon) + 540) % 360) - 180, at(path.lat)], zoom: at(path.zoom), pitch: at(path.pitch), bearing: 0,
    padding: path.padding }
}


// Playback camera: glide toward the last six months of travel, pulling out for long flights (for a far-away trip, where it went, as
// with featured trips), tilted the same way, so the view drifts with the window instead of jumping.
const play = { follow: false, last: 0, fastUntil: 0 }
// flights at least this long get their own wide shot during playback; playback runs about 130 days a
// second, so 'ahead' is about a second of warning and 'behind' about a third of a second to watch it land
const LONG_ARC_KM = 3000, LONG_AHEAD_DAYS = 130, LONG_BEHIND_DAYS = 40
function followPlayback() {
  if (!map || !ui.playing || !play.follow || props.playhead == null || trip) return
  const now = performance.now(), dt = Math.min(100, now - play.last); play.last = now
  const head = yearToDays(props.playhead), from = head - 182
  // a long flight draws in a blink at this speed, so pull out ahead of it: from about a second before it
  // leaves until half a second after it lands, frame both ends (and anything else long in that span)
  const long = journeyData.arcs.filter((a) => (a.km ?? km([a.lon1, a.lat1], [a.lon2, a.lat2])) >= LONG_ARC_KM
    && a.d1 <= head + LONG_AHEAD_DAYS && a.d2 >= head - LONG_BEHIND_DAYS)
  let target, tau = now < play.fastUntil ? 450 : 1400 // normally about a second and a half to close the gap
  if (long.length) {
    const ext = lonLatExtent(long.flatMap((a) => [[a.lon1, a.lat1], [a.lon2, a.lat2]]))
    target = { ...cameraFor(ext, 0.25), pitch: pitchFor(ext) }
    tau = 700 // get there in time
    play.fastUntil = now + 1500 // and come back in quickly afterwards, for the short hops after landing
  } else {
    // after a long flight, only what happened since landing (and just ahead) counts, so the camera
    // drops straight onto the new place instead of drifting back toward the old one
    const landed = Math.max(-Infinity, ...journeyData.arcs.filter((a) => a.d2 <= head
      && (a.km ?? km([a.lon1, a.lat1], [a.lon2, a.lat2])) >= LONG_ARC_KM).map((a) => a.d2))
    const since = Math.max(from, landed), until = head + 20
    const stops = journeyData.stops.filter((s) => s.d >= since && s.d <= until)
    if (!stops.length) return // nothing recent: hold the view
    const arcs = journeyData.arcs.filter((a) => a.d2 >= since && a.d1 <= until)
    target = tripOverview(stops, arcs, destinationOf(stops, arcs))
    if (!target) return
    target.zoom = Math.min(target.zoom, 6)
  }
  const c = map.getCenter(), z = map.getZoom(), p = map.getPitch()
  const k = 1 - Math.exp(-dt / tau)
  const dLon = ((((target.center[0] - c.lng) % 360) + 540) % 360) - 180
  map.jumpTo({ center: [c.lng + dLon * k, c.lat + (target.center[1] - c.lat) * k], zoom: z + (target.zoom - z) * k,
    pitch: p + (target.pitch - p) * k, bearing: 0, padding: target.padding })
}

let playStops = null // what the stops layer holds during playback, so it only changes when it must
function renderArcs() {
  if (!overlay) return
  const [a, b] = windowSpan()
  let start = yearToDays(a), now = yearToDays(b), tail = 0
  let data = journeyData.arcs
  if (props.playhead != null && !trip) {
    // playback: a window rolling month by month, its oldest travel fading out
    now = yearToDays(props.playhead); start = yearToDays(props.playhead - PLAY_TRAIL_YEARS); tail = PLAY_FADE_DAYS
    data = data.filter((d) => d.d2 >= start - tail && d.d1 <= now)
    const shown = journeyData.stops.filter((s) => s.d >= start - tail && s.d <= now)
    const key = `${shown.length}:${shown[0]?.d}:${shown.at(-1)?.d}`
    if (key !== playStops) { playStops = key; setStops(shown) }
  }
  if (trip?.arcs) ({ startD: start, head: now, arcs: data } = trip)
  overlay.setProps({
    layers: [new AnimatedArcLayer({
      id: 'journeys',
      data,
      visible: ui.layers.journeys,
      getSourcePosition: (d) => [d.lon1, d.lat1, 0],
      getTargetPosition: (d) => [d.lon2, d.lat2, 0],
      getSourceTimestamp: (d) => d.d1,
      getTargetTimestamp: (d) => d.d2,
      getSourceColor: (d) => [...yearColor(d.year, ...yearSpan), 204], // a little see-through, so arcs don't drown out the rest
      getTargetColor: (d) => [...yearColor(d.year, ...yearSpan), 204],
      getHeight: 0.22,
      getWidth: 1.6,
      widthMinPixels: 1.2,
      greatCircle: true,
      timeRange: [start, now],
      tail,
      updateTriggers: { getSourceColor: yearSpan, getTargetColor: yearSpan },
    })],
  })
}

let footprintFor = null
async function applySelectionExtent() {
  const p = projectById[ui.selected]
  const want = p?.footprint?.geojson ?? null
  if (want === footprintFor) return
  footprintFor = want
  const f = want ? await loadFootprint(want) : null
  if (footprintFor === want) map?.getSource('footprint')?.setData(collection(f ? [f] : []))
}

function applyHighlight() {
  if (!map?.getLayer('career-pin')) return
  applySelectionExtent()
  const [a, b] = ui.range ?? [0, 9999]
  const on = ui.range ? activeIn(a, b - 1).map((c) => c.id) : career.map((c) => c.id)
  const sel = ui.selected ?? ''
  const op = ['case', ['==', ['get', 'id'], sel], 1, ['in', ['get', 'id'], ['literal', on]], 0.95, 0.18]
  map.setPaintProperty('career-pin', 'circle-opacity', ['case', ['get', 'hollow'], 0, op])
  map.setPaintProperty('career-pin', 'circle-stroke-opacity', op)
  const cert = ['==', ['get', 'kind'], 'cert']
  map.setPaintProperty('career-pin', 'circle-radius', ['case', cert, 3.5, 6])
  for (const l of ['career-pulse', 'region-pulse']) map.setFilter(l, ['==', ['get', 'id'], sel])
  if (sel) startPulse(); else stopPulse()
  map.setPaintProperty('region-fill', 'fill-opacity', ['case', ['==', ['get', 'id'], sel], 0.32, 0.18])
  map.setPaintProperty('region-line', 'line-opacity', ['case', ['==', ['get', 'id'], sel], 1, 0.55])
  map.setPaintProperty('region-line', 'line-width', ['case', ['==', ['get', 'id'], sel], 2.2, 1])
}

function applyLayers() {
  if (!map?.getLayer('career-pin')) return
  const vis = (on) => (on ? 'visible' : 'none')
  for (const id of ['region-fill', 'region-line', 'region-pin', 'footprint-fill', 'footprint-line']) map.setLayoutProperty(id, 'visibility', vis(ui.layers.projects))
  map.setLayoutProperty('career-pin', 'visibility', vis(ui.layers.career))
  map.setLayoutProperty('stop-dot', 'visibility', vis(ui.layers.journeys))
  renderArcs()
}

function focusOn(id) {
  if (!map || !id) return
  stopSpin()
  const opts = { duration: reducedMotion() ? 0 : 1800, essential: true, pitch: 0, bearing: 0 }
  const pad = cardPadding()
  if (regionById[id]) {
    // frame the region with some context around it (less for continents, which are already wide). The zoom
    // is worked out here rather than with map.cameraForBounds, which throws when the padding leaves no room
    // (a phone with the sheet open)
    const [[w, so], [e, n]] = regionById[id].bbox
    const W = el.value?.clientWidth ?? 1200, H = el.value?.clientHeight ?? 800
    const z = zoomForExtent({ west: w, east: e, south: so, north: n }, W - pad.left - pad.right, H - pad.top - pad.bottom, { maxZoom: 8.7 })
    return map.flyTo({ ...opts, center: [(w + e) / 2, (so + n) / 2], zoom: Math.max(globeZoom(), Math.min(8, z - (z < 3 ? 0.2 : 0.7))), padding: pad })
  }
  const c = careerById[id]
  if (c?.location) map.flyTo({ ...opts, center: c.location.center, zoom: c.kind === 'edu' ? 6.2 : 8.5, padding: pad })
}

// The open sky between the card, the timeline and the window edges. Map padding keeps the globe
// (and anything we fly to) centered in that space rather than in the whole window.
function freeArea() {
  const w = el.value?.clientWidth ?? window.innerWidth, h = el.value?.clientHeight ?? window.innerHeight
  const card = document.querySelector('.card')?.getBoundingClientRect()
  const dock = document.querySelector('.dock')?.getBoundingClientRect()
  const a = w < 760 // phones: timeline across the top, card as a bottom sheet
    ? { top: (dock?.bottom ?? 56) + 8, bottom: h - (card?.top ?? h * 0.62) + 8, left: 8, right: 8 }
    : { top: 16, bottom: h - (dock?.top ?? h - 160) + 16, left: (card?.right ?? 436) + 16, right: 16 }
  // an expanded phone sheet can cover nearly everything: always leave the map some room, or its camera
  // math breaks (zero or negative space gives a NaN zoom)
  const MIN = 120
  if (h - a.top - a.bottom < MIN) a.bottom = Math.max(0, h - a.top - MIN)
  if (h - a.top - a.bottom < MIN) a.top = Math.max(0, h - MIN)
  if (w - a.left - a.right < MIN) a.left = Math.max(0, w - a.right - MIN)
  return a
}

// focus padding: the free area plus some breathing room around the subject
function cardPadding() {
  const a = freeArea(), m = (el.value?.clientWidth ?? 1200) < 760 ? 16 : 40
  return { top: a.top + m, bottom: a.bottom + m, left: a.left + m, right: a.right + m }
}

// zoom at which the whole globe fills most of the free area (radius = 512 * 2^z / 2π px)
function globeZoom() {
  const a = freeArea(), w = el.value?.clientWidth ?? 1200, h = el.value?.clientHeight ?? 800
  const r = Math.max(40, 0.44 * Math.min(w - a.left - a.right, h - a.top - a.bottom))
  return Math.log2((2 * Math.PI * r) / 512)
}

function fitToFreeArea() {
  if (!map) return
  map.setPadding(freeArea())
}

// Frame the travel in the timeline window: every stop and arc end in those years, fitted to the open area
// with a little margin. Years without travel fall back to where you worked or studied then.
function focusRange() {
  if (!map || !ui.range || ui.trip || (ui.playing && !reducedMotion())) return // playback steers itself
  let pts = journeyData.stops.map((s) => [s.lon, s.lat])
  if (!pts.length) pts = activeIn(ui.range[0], ui.range[1] - 1).filter((c) => c.location && !c.remote).map((c) => c.location.center)
  if (!pts.length) return
  const ext = lonLatExtent(pts)
  const pad = cardPadding(), w = el.value?.clientWidth ?? 1200, h = el.value?.clientHeight ?? 800
  const zoom = zoomForExtent(ext, w - pad.left - pad.right, h - pad.top - pad.bottom, { minZoom: globeZoom(), maxZoom: 7 })
  stopSpin()
  map.easeTo({ center: extentCenter(ext), zoom, pitch: 0, bearing: 0, duration: reducedMotion() ? 0 : 1200, padding: pad })
}

let pulse
function startPulse() {
  if (pulse || !map) return
  const still = reducedMotion()
  const step = (t) => {
    if (!map?.getLayer('career-pulse')) { pulse = null; return }
    // push out and fade over 1.3 s, then rest 0.9 s with nothing shown, and repeat
    const EXPAND = 1300, CYCLE = 2200
    const k = t % CYCLE
    const ph = still ? 0.45 : Math.min(1, k / EXPAND)
    const eased = 1 - (1 - ph) ** 2 // fast start, gentle finish
    const visible = still || k < EXPAND
    for (const l of ['career-pulse', 'region-pulse']) {
      map.setPaintProperty(l, 'circle-radius', 5 + 17 * eased)
      map.setPaintProperty(l, 'circle-stroke-opacity', visible ? 0.9 * (1 - ph) : 0)
    }
    pulse = still ? null : requestAnimationFrame(step)
  }
  pulse = requestAnimationFrame(step)
}
function stopPulse() {
  cancelAnimationFrame(pulse); pulse = null
  for (const l of ['career-pulse', 'region-pulse']) if (map?.getLayer(l)) map.setPaintProperty(l, 'circle-stroke-opacity', 0)
}

function startSpin() {
  if (reducedMotion()) return
  let last = performance.now()
  const step = (t) => {
    const dt = Math.min(64, t - last); last = t
    if (map && !map.isMoving()) { const c = map.getCenter(); map.setCenter([c.lng + dt * 0.0016, c.lat]) }
    spin = requestAnimationFrame(step)
  }
  spin = requestAnimationFrame(step)
}
function stopSpin() { cancelAnimationFrame(spin); spin = null; tourId++ }

// The tour (About tab): back to the view the page opens with, the whole globe tilted a little and turning
// slowly. Taking hold of the map stops the turning.
const LOAD_PITCH = 10 // the globe's tilt on first load and on the tour
let tourId = 0
function startTour() {
  if (!map) return
  stopSpin()
  const id = tourId, still = reducedMotion()
  map.easeTo({ center: [map.getCenter().lng, 18], zoom: globeZoom(), pitch: LOAD_PITCH, bearing: 0, padding: freeArea(),
    duration: still ? 0 : 2200, essential: true })
  if (!still) map.once('moveend', () => { if (id === tourId) startSpin() })
}

function addLayers() {
  // footprint of the selected project (e.g. FIFA member associations), loaded on demand
  map.addSource('footprint', { type: 'geojson', data: collection([]) })
  map.addLayer({ id: 'footprint-fill', type: 'fill', source: 'footprint', paint: { 'fill-color': PROJECT_COLOR, 'fill-opacity': 0.15 } })
  map.addLayer({ id: 'footprint-line', type: 'line', source: 'footprint', paint: { 'line-color': PROJECT_LINE, 'line-width': 0.6, 'line-opacity': 0.45 } })

  map.addSource('regions', { type: 'geojson', data: collection(regionFeatures) })
  map.addLayer({ id: 'region-fill', type: 'fill', source: 'regions', layout: { 'fill-sort-key': ['-', 0, ['get', 'area']] }, paint: { 'fill-color': PROJECT_COLOR, 'fill-opacity': 0.18 } })
  map.addLayer({ id: 'region-line', type: 'line', source: 'regions', layout: { 'line-sort-key': ['-', 0, ['get', 'area']] }, paint: { 'line-color': PROJECT_LINE, 'line-width': 1, 'line-opacity': 0.7 } })

  map.addSource('region-pins', { type: 'geojson', data: smallRegionPins })
  map.addLayer({ id: 'region-pin', type: 'circle', source: 'region-pins', paint: {
    'circle-radius': ['case', ['get', 'global'], 5, 4], 'circle-color': PROJECT_COLOR,
    'circle-stroke-color': PROJECT_LINE, 'circle-stroke-width': ['case', ['get', 'global'], 2, 1],
    'circle-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0.95, 6, 0],
    'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 1, 6, 0] } })

  map.addLayer({ id: 'region-pulse', type: 'circle', source: 'region-pins', filter: ['==', ['get', 'id'], ''],
    paint: { 'circle-radius-transition': { duration: 0 }, 'circle-stroke-opacity-transition': { duration: 0 }, 'circle-radius': 6, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': PROJECT_COLOR, 'circle-stroke-width': 2, 'circle-stroke-opacity': 0 } })

  map.addSource('stops', { type: 'geojson', data: collection([]) })
  map.addLayer({ id: 'stop-dot', type: 'circle', source: 'stops', paint: {
    'circle-radius': ['interpolate', ['linear'], ['get', 'photos'], 1, 2.2, 40, 5],
    'circle-color': ['get', 'color'], 'circle-opacity': 0.85, 'circle-stroke-width': 0 } })

  map.addSource('career', { type: 'geojson', data: careerPins })
  // certifications are small dots drawn on top of the job pin where they were earned
  map.addLayer({ id: 'career-pin', type: 'circle', source: 'career', layout: { 'circle-sort-key': ['case', ['==', ['get', 'kind'], 'cert'], 1, 0] }, paint: {
    'circle-radius': ['case', ['==', ['get', 'kind'], 'cert'], 3.5, 6],
    'circle-color': ['get', 'color'],
    'circle-opacity': ['case', ['get', 'hollow'], 0, 0.95],
    'circle-stroke-color': ['get', 'color'],
    'circle-stroke-width': ['case', ['get', 'hollow'], 2, ['==', ['get', 'kind'], 'cert'], 1, 1.5],
    'circle-stroke-opacity': 0.95,
    'circle-pitch-alignment': 'map',
  } })

  // the selected pin pulses: an expanding ring that fades out, as in the wireframes
  map.addLayer({ id: 'career-pulse', type: 'circle', source: 'career', filter: ['==', ['get', 'id'], ''],
    paint: { 'circle-radius-transition': { duration: 0 }, 'circle-stroke-opacity-transition': { duration: 0 }, 'circle-radius': 6, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 2, 'circle-stroke-opacity': 0 } })

  // hover labels; clicks select into the card
  popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10, className: 'globe-tip' })
  // a pin's or a stop's tooltip sits on the point itself, so it stays with it while the map zooms or flies;
  // over an area (a project region) it follows the pointer
  const anchor = (e) => { const g = e.features[0].geometry; return g.type === 'Point' ? g.coordinates : e.lngLat }
  const tip = (html) => (e) => { map.getCanvas().style.cursor = 'pointer'; popup.setLngLat(anchor(e)).setHTML(html(e.features[0].properties)).addTo(map); placeTip() }
  // MapLibre keeps a tooltip inside the window but knows nothing of the timeline: if the tooltip would sit on
  // it, flip it to the other side of the point (above it on a desktop, below it on a phone). Re-checked as
  // the map moves, so a tooltip riding along with a fly-in stays clear too.
  function placeTip() {
    if (!popup?.isOpen()) return
    popup.options.anchor = undefined
    popup.setLngLat(popup.getLngLat())
    const dock = document.querySelector('.dock')?.getBoundingClientRect(), r = popup.getElement()?.getBoundingClientRect()
    if (!dock || !r || r.right < dock.left || r.left > dock.right || r.bottom < dock.top || r.top > dock.bottom) return
    const y = map.project(popup.getLngLat()).y + map.getContainer().getBoundingClientRect().top
    popup.options.anchor = dock.top > y ? 'bottom' : 'top'
    popup.setLngLat(popup.getLngLat())
  }
  map.on('move', placeTip)
  const untip = () => { map.getCanvas().style.cursor = ''; popup.remove() }
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const regionTip = tip((p) => `<b>${esc(p.title)}</b><br>${esc(p.label)}`)
  map.on('mousemove', 'region-fill', regionTip)
  map.on('mousemove', 'region-pin', regionTip)
  // several entries can share a spot (a job and the certification earned there, or neighbouring
  // offices): list them grouped by place
  map.on('mousemove', 'career-pin', (e) => {
    map.getCanvas().style.cursor = 'pointer'
    const places = new Map(), seen = new Set()
    for (const f of e.features) {
      const p = f.properties
      if (seen.has(p.id)) continue
      seen.add(p.id)
      const key = p.label + (p.remote ? ' · remote' : '')
      if (!places.has(key)) places.set(key, [])
      places.get(key).push(`<div><b>${esc(p.title)}</b><br>${esc(p.org)}${p.kind === 'cert' ? ' · certification' : ''}</div>`)
    }
    // keep it short where many offices sit close together (the DC area); zooming in separates them
    let budget = 5, hidden = 0
    const parts = []
    for (const [place, rows] of places) {
      if (budget <= 0) { hidden += rows.length; continue }
      parts.push(`<div class="tip-place">${esc(place)}</div>${rows.slice(0, budget).join('')}`)
      hidden += Math.max(0, rows.length - budget); budget -= rows.length
    }
    const html = parts.join('<hr class="tip-sep">') + (hidden ? `<div class="tip-more">+${hidden} more nearby · zoom in</div>` : '')
    popup.setLngLat(anchor(e)).setHTML(html).addTo(map)
    placeTip()
  })

  map.on('mousemove', 'stop-dot', tip((p) => `<b>${esc(p.place)}</b><br>${p.year} · ${p.photos} photo${p.photos > 1 ? 's' : ''}`))
  for (const l of ['region-fill', 'region-pin', 'career-pin', 'stop-dot']) map.on('mouseleave', l, untip)
  map.on('click', (e) => {
    const f = map.queryRenderedFeatures(e.point, { layers: ['career-pin', 'stop-dot', 'region-pin', 'region-fill'].filter((l) => map.getLayoutProperty(l, 'visibility') !== 'none') })[0]
    if (!f || f.layer.id === 'stop-dot') return // a travel stop on top: don't select the project underneath
    select(f.properties.id, f.layer.id === 'career-pin' ? 'resume' : 'projects') // the sheet keeps its height
    if (!ui.selected) untip() // tapping the selected item again deselects it: its tooltip goes too
  })
  // taking hold of the map stops the spin and any trip camera-follow
  for (const ev of ['mousedown', 'touchstart', 'wheel']) map.on(ev, () => { stopSpin(); play.follow = false; if (trip) trip.follow = false })

  overlay = new MapLibreOverlay({ interleaved: true, layers: [] })
  map.addControl(overlay)
  applyHighlight(); applyLayers()
}

onMounted(async () => {
  if (failed.value) return
  // the map's own attribution sits under the timeline; the credit is shown in the card instead (InfoCard)
  map = createMap(el.value, { center: [-60, 28], zoom: window.innerWidth < 760 ? 0.9 : 1.6, minZoom: 0.6, maxZoom: 9, attributionControl: false })
  map.on('error', () => {})
  map.on('style.load', () => {
    map.setProjection({ type: 'globe' })
    map.setSky?.({ 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 6, 0.2] })
    addLayers()
    refreshJourneys()
    fitToFreeArea()
    if (ui.selected) focusOn(ui.selected)
    else { map.jumpTo({ zoom: globeZoom(), pitch: LOAD_PITCH }); startSpin() }
    // keep the globe centered when the window, the timeline or the phone sheet changes size
    resizeObs = new ResizeObserver(() => { if (!map.isMoving()) fitToFreeArea() })
    for (const n of [el.value, document.querySelector('.dock'), document.querySelector('.card')]) if (n) resizeObs.observe(n)
  })
  index = await loadIndex()
  const ys = Object.keys(index.years).map(Number)
  if (ys.length) yearSpan = [Math.min(...ys), Math.max(...ys)]
  if (map?.getSource('stops')) refreshJourneys()
})

onBeforeUnmount(() => { cancelAnimationFrame(trip?.raf); resizeObs?.disconnect(); stopSpin(); cancelAnimationFrame(pulse); popup?.remove(); map?.remove(); map = null; overlay = null })

watch(() => ui.selected, (id) => { if (id) ui.trip = null; applyHighlight(); focusOn(id) })
watch(() => [ui.trip, ui.tripRun], startTrip)
watch(() => ui.tour, startTour)
// a new window loads its years first, then frames their travel (after the drop when dragging)
watch(() => ui.range?.join(), async () => { applyHighlight(); await refreshJourneys(); if (!ui.brushing) focusRange() })
watch(() => ui.brushing, async (b) => { if (!b && ui.range) { await refreshJourneys(); focusRange() } })
watch(() => ({ ...ui.layers }), applyLayers)
// hiding work & study clears a selected work, study or certification entry (focusOn(null) leaves the camera alone)
watch(() => ui.layers.career, (on) => { if (!on && careerById[ui.selected]) ui.selected = null })
watch(() => props.playhead, (head, prev) => {
  if (head == null && prev != null && !trip) { playStops = null; setStops(journeyData.stops) } // playback ended
  renderArcs()
  followPlayback()
})
watch(() => ui.playing, (on) => { if (on) { play.follow = !reducedMotion(); play.last = performance.now(); stopSpin() } })

defineExpose({ focusOn })
</script>

<template>
  <div ref="el" class="globe" :class="{ failed }" aria-label="Globe showing projects, career locations and photo journeys" role="img">
    <div v-if="failed" class="no-webgl">The globe needs WebGL. Everything is still in the card.</div>
  </div>
</template>

<style scoped>
.globe { position: fixed; inset: 0; z-index: 1; background: transparent; }
.no-webgl { position: absolute; bottom: 20px; right: 20px; color: rgba(255,255,255,.6); font-size: 13px; }
</style>
<style>
.globe .maplibregl-canvas { outline: none; }
.globe-tip .maplibregl-popup-content { font-size: 12.5px; line-height: 1.4; padding: 8px 11px; pointer-events: none; max-width: 280px; }
.globe-tip .tip-sep { border: 0; border-top: 1px solid rgba(255,255,255,.15); margin: 5px 0; }
.globe-tip .tip-place { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: rgba(255,255,255,.55); margin-bottom: 2px; }
.globe-tip .maplibregl-popup-content .tip-place + div, .globe-tip .maplibregl-popup-content div + div { margin-top: 3px; } /* inside the box only: the box itself follows the arrow */
.globe-tip .tip-more { margin-top: 6px; font-size: 11px; color: rgba(255,255,255,.55); }
</style>
