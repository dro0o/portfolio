// Photo journeys produced by scripts/photos/photos_to_arcs.py (metadata only, privacy-screened).
// index.json is small and loads first (timeline histogram); year files load when the window needs them.
const BASE = (import.meta.env.VITE_JOURNEYS_BASE || '/data/journeys').replace(/\/$/, '')
const DAY = 86400
const EPOCH = Date.UTC(2000, 0, 1) / 1000 // deck.gl timestamps are float32: keep them small (days since 2000)

let indexPromise
const yearFiles = new Map()

export function loadIndex() {
  indexPromise ??= fetch(`${BASE}/index.json`).then((r) => (r.ok ? r.json() : { years: {} })).catch(() => ({ years: {} }))
  return indexPromise
}

function yearStart(y) { return Date.UTC(y, 0, 1) / 1000 }
const toDays = (year, t) => (yearStart(year) + t - EPOCH) / DAY
/** 'YYYY-MM-DD' → days since 2000 (the arcs' time scale) */
export const dateToDays = (iso) => (Date.parse(`${iso}T00:00:00Z`) / 1000 - EPOCH) / DAY

// playback: a rolling window, this many years of travel behind the playhead, whose oldest arcs and
// stops fade out over PLAY_FADE_DAYS instead of vanishing a whole year at a time
export const PLAY_TRAIL_YEARS = 1
export const PLAY_FADE_DAYS = 60

/** decimal year → days since 2000; exact at month starts (2016 + 2/12 is Mar 1, 2016), linear within a month */
export function yearToDays(v) {
  const y = Math.floor(v + 1e-9), m = Math.max(0, (v - y) * 12), mi = Math.min(11, Math.floor(m + 1e-9))
  const a = Date.UTC(y, mi, 1) / 1000, b = Date.UTC(y, mi + 1, 1) / 1000
  return (a + (m - mi) * (b - a) - EPOCH) / DAY
}
/** 'YYYY-MM-DD' → the decimal year of that date's month start (2023-03-04 → 2023 + 2/12) */
export const monthOfDate = (iso) => +iso.slice(0, 4) + (+iso.slice(5, 7) - 1) / 12

export function loadYear(year, meta) {
  if (!yearFiles.has(year)) {
    yearFiles.set(year, fetch(`${BASE}/${meta.file}`).then((r) => (r.ok ? r.json() : null)).then((b) => {
      if (!b) return null
      // format 2 stores whole days or hours since Jan 1; format 1 stored seconds
      const per = { day: DAY, hour: 3600 }[b.time_unit] ?? 1
      const t = (v) => v * per
      return {
        arcs: b.arcs.map((a) => ({ ...a, year, d1: toDays(year, t(a.time1)), d2: toDays(year, t(a.time2)) })),
        stops: b.stops.map((s) => ({ ...s, year, d: toDays(year, t(s.time)) })),
      }
    }).catch(() => null))
  }
  return yearFiles.get(year)
}

// the brand gradient, blue (oldest) to green (newest), shared by arcs, stops and the histogram
export function yearColor(y, y0, y1) {
  const t = y1 > y0 ? Math.min(1, Math.max(0, (y - y0) / (y1 - y0))) : 1
  const a = [2, 161, 249], b = [39, 241, 156] // #02A1F9 → #27F19C, as in site.yml's theme
  return a.map((v, i) => Math.round(v + (b[i] - v) * t))
}
export const rgb = (c) => `rgb(${c.join(',')})`
