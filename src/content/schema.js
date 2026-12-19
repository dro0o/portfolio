// Content schema: the contract between /content (information) and /src (display).
// Shared by the app (src/content/index.js) and `npm run check:content`.
import { z } from 'zod'

const lngLat = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])
const location = z.object({ label: z.string(), center: lngLat })
const media = z.string().min(1) // path under /public, or a full URL
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected a hex color like #02A1F9')

const site = z.object({
  name: z.string(),
  title: z.string(),
  description: z.string().optional(),
  url: z.string().url(),
  logo: media,
  project_logo: media.optional(),
  background: media.optional(),
  theme: z.object({
    primary: color,
    secondary: color,
    font_display: z.string(),
    font_body: z.string(),
  }),
  map: z.object({ style: z.string().url(), attribution_note: z.string().optional() }),
  hero: z.object({
    title: z.string(),
    values: z.array(z.string()),
    seconds_per_stop: z.number().positive().default(14),
    stops: z.array(
      z.object({
        label: z.string().optional(),
        center: lngLat,
        zoom: z.number().default(10),
        pitch: z.number().min(0).max(85).default(0),
        bearing: z.number().default(0),
      }),
    ).min(1),
  }),
  nav: z.array(z.object({ label: z.string(), to: z.string(), icon: z.string() })),
  contact: z.array(
    z.object({
      type: z.enum(['email', 'phone', 'github', 'linkedin', 'youtube', 'website']),
      label: z.string(),
      url: z.string(),
    }),
  ),
})

// 'YYYY-MM-DD' (YAML may hand over a Date object)
const isoDate = z
  .union([z.string(), z.date()])
  .transform((d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d))
  .refine((d) => /^\d{4}-\d{2}-\d{2}$/.test(d), { message: "dates are 'YYYY-MM-DD'" })

const about = z.object({
  photo: media.optional(),
  photo_caption: z.string().optional(),
  tagline: z.array(z.string()).default([]),
  paragraphs: z.array(z.string()).min(1),
  closing: z.string().optional(),
  // featured trips replayed on the globe from the About tab
  trips: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/, 'ids use lowercase letters, digits and dashes'),
        title: z.string(),
        start: isoDate,
        end: isoDate,
        summary: z.string().optional(),
        // ease out to the whole trip when it ends; off for far-flung trips where that view is jarring
        overview: z.boolean().default(true),
      }).refine((t) => t.start <= t.end, { message: 'start must not be after end' }),
    )
    .default([]),
})

const tech = z.record(z.object({ name: z.string(), icon: media }))

const projects = z.array(
  z.object({
    id: z.string().regex(/^[a-z0-9-]+$/, 'ids use lowercase letters, digits and dashes'),
    title: z.string(),
    summary: z.string(),
    media: z.object({ video: media.optional(), poster: media.optional() }).default({}),
    links: z
      .array(z.object({ type: z.enum(['demo', 'github', 'youtube', 'report', 'website']), url: z.string() }))
      .default([]),
    tech: z.array(z.string()).default([]),
    dates: z.string().optional(), // e.g. 'May 2026 - Jun 2026'
    location: location.optional(),
    // how the project is drawn on the globe: a file in content/regions, or a radius around location
    region: z
      .union([
        z.object({ geojson: z.string().regex(/^[a-z0-9-]+$/, 'region file name, without .geojson') }),
        z.object({ radius_km: z.number().positive().max(5000) }),
      ])
      .optional(),
    // global projects: the region is only an anchor (where it was prototyped, an HQ); the card says
    // "Global · <location label>" and the globe shows just the region
    scope: z.enum(['global']).optional(),
    // optional extent drawn while the project is selected: a file in content/footprints
    footprint: z.object({ geojson: z.string().regex(/^[a-z0-9-]+$/, 'footprint file name, without .geojson') }).optional(),
  }),
)

const resume = z.object({
  education: z.array(
    z.object({
      degree: z.string(),
      school: z.string(),
      detail: z.string().optional(),
      dates: z.string().optional(), // e.g. "2017 - May 2020"; drives the timeline lanes
      remote: z.boolean().default(false),
      url: z.string().optional(), // school's site (logo links here)
      logo: media.optional(),
      location: location.optional(),
    }),
  ),
  certifications: z
    .array(
      z.object({
        name: z.string(),
        issuer: z.string().optional(),
        date: z.union([z.string(), z.number()]).transform(String).optional(),
        url: z.string().optional(), // issuing organization's site (logo links here)
        credential_url: z.string().optional(), // verification link (name links here)
        logo: media.optional(),
        remote: z.boolean().default(false),
        location: location.optional(), // where it was earned (puts it on the globe)
      }),
    )
    .default([]),
  skills: z.array(z.object({ group: z.string(), items: z.string() })),
  experience: z.array(
    z.object({
      role: z.string(),
      org: z.string(),
      short: z.string().optional(), // timeline label, e.g. 'BAH'
      dates: z.string(),
      remote: z.boolean().default(false), // hollow pin at the organization's location
      url: z.string().optional(),
      logo: media.optional(),
      location: location.optional(),
      bullets: z.array(z.string()).default([]),
    }),
  ),
})

const journey = z.object({
  title: z.string(),
  date: z.union([z.string(), z.date()]).transform((d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d)).optional(),
  description: z.string().optional(),
  color: color.optional(),
  photos: z
    .array(
      z.object({
        src: media,
        thumb: media.optional(),
        center: lngLat,
        taken: z.union([z.string(), z.date()]).transform((d) => (d instanceof Date ? d.toISOString() : d)).optional(),
        caption: z.string().optional(),
      }),
    )
    .min(1),
})

export const schemas = { site, about, tech, projects, resume, journey }

function describe(file, err) {
  return err.issues
    .map((i) => `content/${file}: ${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`)
    .join('\n')
}

/**
 * Validate raw YAML objects. Returns { content, errors }.
 * raw = { site, about, tech, projects, resume, journeys: { 'name.yml': obj } }
 * fileExists(path) is optional; when given, local media paths are checked too.
 */
export function loadContent(raw, fileExists) {
  const errors = []
  const content = {}
  for (const key of ['site', 'about', 'tech', 'projects', 'resume']) {
    const r = schemas[key].safeParse(raw[key])
    if (r.success) content[key] = r.data
    else errors.push(describe(`${key}.yml`, r.error))
  }
  content.journeys = []
  for (const [file, obj] of Object.entries(raw.journeys ?? {})) {
    const r = schemas.journey.safeParse(obj)
    const slug = file.split('/').pop().replace(/\.ya?ml$/, '')
    if (r.success) content.journeys.push({ id: slug, ...r.data })
    else errors.push(describe(`journeys/${slug}.yml`, r.error))
  }
  content.journeys.sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))

  // Cross-references
  const ids = new Set()
  for (const p of content.projects ?? []) {
    if (ids.has(p.id)) errors.push(`content/projects.yml: duplicate id "${p.id}"`)
    ids.add(p.id)
    for (const t of p.tech)
      if (content.tech && !content.tech[t])
        errors.push(`content/projects.yml: ${p.id}: unknown tech "${t}" (add it to content/tech.yml)`)
  }

  for (const p of content.projects ?? []) {
    if (p.region && !p.location) errors.push(`content/projects.yml: ${p.id}: region needs a location (its label and center)`)
    if (p.region?.geojson && raw.regions && !raw.regions[p.region.geojson])
      errors.push(`content/projects.yml: ${p.id}: no content/regions/${p.region.geojson}.geojson (npm run regions)`)
    if (p.footprint && raw.footprints && !raw.footprints.includes(p.footprint.geojson))
      errors.push(`content/projects.yml: ${p.id}: no content/footprints/${p.footprint.geojson}.geojson (npm run regions)`)
  }
  content.regions = raw.regions ?? {}

  if (fileExists) {
    const check = (file, path) => {
      if (typeof path === 'string' && path.startsWith('/') && !fileExists(decodeURI(path)))
        errors.push(`content/${file}: file not found in public/: ${path}`)
    }
    const walk = (file, v) => {
      if (Array.isArray(v)) v.forEach((x) => walk(file, x))
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
        if (['logo', 'project_logo', 'background', 'photo', 'icon', 'video', 'poster', 'src', 'thumb'].includes(k)) check(file, x)
        else if (k === 'url' && typeof x === 'string' && x.startsWith('/media/')) check(file, x)
        else walk(file, x)
      }
    }
    for (const key of ['site', 'about', 'tech', 'projects', 'resume']) walk(`${key}.yml`, content[key])
    for (const j of content.journeys) walk(`journeys/${j.id}.yml`, j)
  }
  return { content, errors }
}
