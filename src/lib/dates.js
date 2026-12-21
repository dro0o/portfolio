// Display helpers for resume date ranges written in content as "Jul 2020 - Mar 2026" or "Nov 2026 - Present".
/** The end of the current month in decimal years (Dec 2026 → 2027): where the timeline and "Present" stop. */
export function nowEnd(d = new Date()) {
  return d.getFullYear() + (d.getMonth() + 1) / 12
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function point(s) {
  s = s.trim()
  if (/^(present|current|now)$/i.test(s)) {
    const now = new Date()
    return { y: now.getFullYear(), m: now.getMonth(), present: true }
  }
  const mo = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{4})$/)
  if (mo) {
    const m = MON.findIndex((x) => x.toLowerCase() === mo[1].toLowerCase())
    if (m >= 0) return { y: Number(mo[2]), m }
  }
  const yr = s.match(/^(\d{4})$/)
  return yr ? { y: Number(yr[1]), m: null } : null
}

/** "Jul 2020 - Mar 2026" → { start, end } or null if it isn't a range */
export function parseRange(s) {
  const parts = String(s ?? '').split(/\s+[-–—]\s+|\s+to\s+/i)
  if (parts.length !== 2) return null
  const start = point(parts[0]), end = point(parts[1])
  return start && end ? { start, end } : null
}

const key = (p) => p.y * 12 + (p.m ?? 0)
const label = (p) => (p.present ? 'Present' : p.m == null ? String(p.y) : `${MON[p.m]} ${p.y}`)
const months = (a, b) => (a.m == null || b.m == null ? null : key(b) - key(a) + 1) // inclusive, like LinkedIn

export function duration(n) {
  if (!n || n < 1) return ''
  const y = Math.floor(n / 12), m = n % 12
  return [y && `${y} yr${y > 1 ? 's' : ''}`, m && `${m} mo${m > 1 ? 's' : ''}`].filter(Boolean).join(' ')
}

/** → { range: 'Jul 2020 – Mar 2026', duration: '5 yrs 9 mos' }; unparseable text passes through unchanged */
export function formatRange(s) {
  const r = parseRange(s)
  if (!r) return { range: String(s ?? ''), duration: '' }
  return { range: `${label(r.start)} – ${label(r.end)}`, duration: duration(months(r.start, r.end)) }
}

/** Overall span of several ranges, e.g. all roles at one company */
export function spanOf(list) {
  const rs = list.map(parseRange).filter(Boolean)
  if (!rs.length) return { range: '', duration: '' }
  const start = rs.reduce((a, r) => (key(r.start) < key(a) ? r.start : a), rs[0].start)
  const end = rs.reduce((a, r) => (key(r.end) > key(a) || r.end.present ? r.end : a), rs[0].end)
  return { range: `${label(start)} – ${label(end)}`, duration: duration(months(start, end)) }
}

export const formatted = (s) => {
  const f = formatRange(s)
  return f.duration ? `${f.range} · ${f.duration}` : f.range
}
