// Camera math for the globe, kept free of the map and the DOM so it can be tested on its own.
// Times are days since 2000 (journeys.js); points are [lon, lat]; an extent is { west, east, south, north }.
import { lonLatExtent } from './extent.js'
import { km } from './geo.js'

/** Map animation progress (0..1) to trip time: half by calendar days, half by events (stops, departures,
 *  arrivals), each event getting an equal share. Returns k -> days since 2000. */
export function tripPace(startD, endD, stops, arcs) {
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

const routeOf = (stops, arcs) => [...stops.map((s) => [s.lon, s.lat]), ...arcs.flatMap((a) => [[a.lon1, a.lat1], [a.lon2, a.lat2]])]

/** A far-away trip (spanning more than 90° of longitude or 60° of latitude) is about where it went: the
 *  stops within 2,500 km of the one with the most photos, which leaves out home and the flights there.
 *  Returns a test for "at the destination", or null for a regional trip (CA to PA to AZ). */
export function destinationOf(stops, arcs) {
  const route = routeOf(stops, arcs)
  if (!route.length || !stops.length) return null
  const ext = lonLatExtent(route)
  if (ext.east - ext.west <= 90 && ext.north - ext.south <= 60) return null
  const hub = stops.reduce((m, s) => (s.photos > m.photos ? s : m))
  return ([lon, lat]) => km([hub.lon, hub.lat], [lon, lat]) <= 2500
}

/** What a whole-trip view frames: the route when it is regional; for a far-away trip, the destination. */
export function overviewPoints(stops, arcs, near) {
  return near ? stops.map((s) => [s.lon, s.lat]).filter(near) : routeOf(stops, arcs)
}

/** Tilt for a view: halfway (30°) when it spans long flights, fully (60°) for local travel, easing between
 *  the two from about 1,500 km down to 150 km across. */
export function pitchFor(ext) {
  const across = km([ext.west, ext.south], [ext.east, ext.north])
  const f = Math.min(1, Math.max(0, Math.log(1500 / Math.max(1, across)) / Math.log(10)))
  return 30 + 30 * f
}

/** Gaussian smoothing of a series (edges held), sigma in samples. */
export function smooth(v, sigma) {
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

/** The camera's route through a trip, sampled over the animation: at each moment, the arcs in flight and
 *  the stops near the playhead (about 8% of the trip, at least a day). On a far-away trip only points at
 *  the destination count, so the globe never pulls back for the flights. Moments with nothing to look at
 *  hold the last view (before the first, the first), and the whole path is smoothed over about a tenth of
 *  the animation so the camera glides between legs. cameraFor(ext) turns an extent into { center, zoom,
 *  padding }. Returns null when there is nothing to look at. */
export function cameraPath({ startD, endD, arcs, stops, pace }, near, cameraFor, N = 200) {
  const w = Math.max(1, (endD - startD) * 0.08)
  const views = []
  for (let i = 0; i <= N; i++) {
    const head = pace(i / N), pts = []
    for (const a of arcs) if (a.d1 <= head + w && a.d2 >= head - w) pts.push([a.lon1, a.lat1], [a.lon2, a.lat2])
    for (const s of stops) if (Math.abs(s.d - head) <= w) pts.push([s.lon, s.lat])
    const here = near ? pts.filter(near) : pts
    const ext = here.length ? lonLatExtent(here) : null
    views.push(ext ? { ...cameraFor(ext), pitch: pitchFor(ext) } : null)
  }
  const first = views.find(Boolean)
  if (!first) return null
  let held = first
  const cams = views.map((v) => (held = v ?? held))
  const lon = [cams[0].center[0]] // unwrapped, so smoothing never goes the long way round
  for (let i = 1; i <= N; i++) lon.push(lon[i - 1] + ((((cams[i].center[0] - lon[i - 1]) % 360) + 540) % 360) - 180)
  const sigma = N / 10
  return { lon: smooth(lon, sigma), lat: smooth(cams.map((c) => c.center[1]), sigma),
    zoom: smooth(cams.map((c) => c.zoom), sigma), pitch: smooth(cams.map((c) => c.pitch), sigma), padding: first.padding }
}

/** The camera at progress k (0..1) along a cameraPath, longitude wrapped back into -180..180. */
export function pathAt(path, k) {
  const x = k * (path.lon.length - 1), i = Math.min(path.lon.length - 2, Math.floor(x)), f = x - i
  const at = (v) => v[i] + (v[i + 1] - v[i]) * f
  return { center: [((at(path.lon) + 540) % 360) - 180, at(path.lat)], zoom: at(path.zoom), pitch: at(path.pitch), bearing: 0,
    padding: path.padding }
}

// Playback: flights at least this long get their own wide shot; playback runs about 130 days a second,
// so 'ahead' is about a second of warning and 'behind' about a third of a second to watch it land.
export const LONG_ARC_KM = 3000, LONG_AHEAD_DAYS = 130, LONG_BEHIND_DAYS = 40
const arcKm = (a) => a.km ?? km([a.lon1, a.lat1], [a.lon2, a.lat2])

/** What playback should frame at time `head`: { long: [arcs] } when a long flight is about to leave, is in
 *  the air or just landed; otherwise { stops, arcs } from the last six months, or only since the latest long
 *  flight landed (so the camera drops onto the new place), plus 20 days ahead. null: nothing to look at. */
export function playbackFocus(head, arcs, stops) {
  const long = arcs.filter((a) => arcKm(a) >= LONG_ARC_KM && a.d1 <= head + LONG_AHEAD_DAYS && a.d2 >= head - LONG_BEHIND_DAYS)
  if (long.length) return { long }
  const landed = Math.max(-Infinity, ...arcs.filter((a) => a.d2 <= head && arcKm(a) >= LONG_ARC_KM).map((a) => a.d2))
  const since = Math.max(head - 182, landed), until = head + 20
  const near = stops.filter((s) => s.d >= since && s.d <= until)
  if (!near.length) return null
  return { stops: near, arcs: arcs.filter((a) => a.d2 >= since && a.d1 <= until) }
}

/** One frame of an eased camera move: close the share 1 - e^(-dt/tau) of the gap to target, the short way
 *  round in longitude. */
export function glide(cur, target, dt, tau) {
  const k = 1 - Math.exp(-dt / tau)
  const dLon = ((((target.center[0] - cur.center[0]) % 360) + 540) % 360) - 180
  return { center: [cur.center[0] + dLon * k, cur.center[1] + (target.center[1] - cur.center[1]) * k],
    zoom: cur.zoom + (target.zoom - cur.zoom) * k, pitch: cur.pitch + (target.pitch - cur.pitch) * k }
}
