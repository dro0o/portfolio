// Education and experience from content/resume.yml as one list of timeline + map entries.
import content from '../content/index.js'
import { parseRange } from './dates.js'

const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
// ids go in URLs (#edu-virginia-tech-…): at most 80 characters, cut at a whole word, never ending in a dash
const shorten = (id) => (id.length <= 80 ? id : id.slice(0, 81).replace(/-[^-]*$/, '')).replace(/-+$/, '')
const NOW = new Date()
const nowYear = NOW.getFullYear() + (NOW.getMonth() + 1) / 12

// decimal years: start of the first month, end of the last month
const startOf = (p) => p.y + (p.m ?? 0) / 12
const endOf = (p) => (p.present ? nowYear : p.y + ((p.m ?? 11) + 1) / 12)

export const initials = (s) =>
  s.replace(/[,:].*$/, '').split(/\s+/).filter((w) => !/^(of|the|and|for|at|&)$/i.test(w))
    .map((w) => w[0]).join('').slice(0, 4).toUpperCase()

// Colors come from the logo: its bright outline gradient (#02A1F9 → #27F19C, site.yml theme) is kept for buttons
// and tabs; the data uses the logo's soft fill (sky, aqua, mint) and its pale highlight. A selection pulses in
// its own color; work and certs take deep indigo and violet so they stand apart from recent (mint) travel.
// Travel's ramp is in journeys.js.
export const KIND_COLOR = { edu: '#C4F1F4', job: '#6C72E8', cert: '#9A6BE0' } // study ice, work indigo, certs violet (kept off the mint/aqua of recent travel)
export const PROJECT_COLOR = '#67C8FE' // sky, drawn faint over the dark map
export const PROJECT_LINE = '#67C8FE'
export const colorOf = (kind) => KIND_COLOR[kind] ?? KIND_COLOR.job

// a single date ("Mar 2024") becomes a one-month range
const asRange = (d) => (d && !/\s[-–—]\s|\sto\s/i.test(String(d)) ? `${d} - ${d}` : d)

function entry(kind, src, title, org, dates) {
  const r = parseRange(asRange(dates))
  const present = /present/i.test(dates ?? '')
  return {
    id: shorten(`${kind}-${slug(org)}-${slug(title)}`),
    kind, present,
    title, org, short: src.short ?? org.replace(/,.*$/, ''), dates: dates ?? '',
    remote: !!src.remote, url: src.url, logo: src.logo, location: src.location,
    start: r ? startOf(r.start) : null, end: r ? endOf(r.end) : null,
    src,
  }
}

export const career = [
  ...content.resume.experience.map((x) => entry('job', x, x.role, x.org, x.dates)),
  ...content.resume.education.map((e) => entry('edu', e, e.degree, e.school, e.dates)),
  ...content.resume.certifications.map((c) => entry('cert', c, c.name, c.issuer || c.name, c.date)),
]

export const careerById = Object.fromEntries(career.map((c) => [c.id, c]))

/** entries overlapping the years [a, b] inclusive (decimal years work too: activeIn(from, to - 1) for [from, to)) */
export const activeIn = (a, b) => career.filter((c) => c.start != null && c.start < b + 1 && c.end > a)
