#!/usr/bin/env node
/*
 * Turn a folder of photos into a map "journey".
 *
 *   npm run photos -- <folder> --title "Highline Trail" [options]
 *
 * Reads GPS + capture time from each photo's EXIF, orders them by time, and writes:
 *   public/media/journeys/<slug>/NN.jpg (+ NN-thumb.jpg)   resized, ALL metadata stripped
 *   content/journeys/<slug>.yml                            edit titles/captions freely
 *
 * Options
 *   --title "..."        journey title (default: folder name)
 *   --slug name          file/URL id (default: from title)
 *   --date YYYY-MM-DD    default: date of the first photo
 *   --color "#FFB347"    trace color
 *   --max N              keep at most N photos, evenly spaced along the trip
 *   --precision N        decimal places kept in coordinates (default 4 ≈ 11 m)
 *   --force              overwrite an existing content/journeys/<slug>.yml
 *
 * Privacy: photos inside any zone listed in .photo-privacy.json are dropped. That file is
 * git-ignored. Create it once, e.g.:
 *   [{ "label": "home", "center": [-77.03, 38.89], "radius_km": 2 }]
 *
 * From Apple Photos: select photos → File → Export → Export N Photos…, kind JPEG,
 * tick "Include: Location", and export into a folder (e.g. photos-in/highline/).
 */
import { readdirSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname, basename, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import exifr from 'exifr'
import sharp from 'sharp'
import YAML from 'yaml'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    title: { type: 'string' }, slug: { type: 'string' }, date: { type: 'string' }, color: { type: 'string' },
    max: { type: 'string' }, precision: { type: 'string', default: '4' }, force: { type: 'boolean', default: false },
  },
})
const dir = positionals[0]
if (!dir || !existsSync(dir)) {
  console.error('Usage: npm run photos -- <photo folder> --title "Journey title" [--max 30] [--color "#FFB347"]')
  process.exit(1)
}

const title = opt.title ?? basename(dir.replace(/\/+$/, ''))
const slug = opt.slug ?? title.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-')
const ymlPath = join(root, 'content', 'journeys', `${slug}.yml`)
if (existsSync(ymlPath) && !opt.force) {
  console.error(`content/journeys/${slug}.yml already exists (captions may have been edited). Use --force to overwrite.`)
  process.exit(1)
}

const zonesFile = join(root, '.photo-privacy.json')
const zones = existsSync(zonesFile) ? JSON.parse(readFileSync(zonesFile, 'utf8')) : []
if (!zones.length) console.warn('⚠ No .photo-privacy.json found: no privacy zones applied (see script header).')

const km = ([a, b], [c, d]) => {
  const r = Math.PI / 180, h = Math.sin(((d - b) * r) / 2) ** 2 + Math.cos(b * r) * Math.cos(d * r) * Math.sin(((c - a) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
const round = (n) => Number(n.toFixed(Number(opt.precision)))

const exts = new Set(['.jpg', '.jpeg', '.png', '.tif', '.tiff', '.webp', '.heic', '.heif'])
const files = readdirSync(dir).filter((f) => exts.has(extname(f).toLowerCase())).sort()
let photos = [], noGps = 0, privateDropped = 0
for (const f of files) {
  const path = join(dir, f)
  let meta
  try { meta = await exifr.parse(path, { gps: true, tiff: true, exif: true, xmp: false, icc: false }) } catch { meta = null }
  if (meta?.latitude == null || meta?.longitude == null) { noGps++; continue }
  const center = [meta.longitude, meta.latitude]
  if (zones.some((z) => km(center, z.center) <= z.radius_km)) { privateDropped++; continue }
  photos.push({ path, file: f, center: [round(center[0]), round(center[1])], taken: meta.DateTimeOriginal ?? meta.CreateDate ?? null })
}
photos.sort((a, b) => (a.taken?.getTime?.() ?? 0) - (b.taken?.getTime?.() ?? 0) || a.file.localeCompare(b.file))

const max = Number(opt.max ?? 0)
if (max && photos.length > max) {
  const step = (photos.length - 1) / (max - 1)
  photos = Array.from({ length: max }, (_, i) => photos[Math.round(i * step)])
}
if (!photos.length) {
  console.error(`No usable photos: ${noGps} without GPS, ${privateDropped} inside privacy zones.`)
  process.exit(1)
}

const outDir = join(root, 'public', 'media', 'journeys', slug)
mkdirSync(outDir, { recursive: true })
const entries = []
for (const [i, p] of photos.entries()) {
  const n = String(i + 1).padStart(2, '0')
  try {
    // .rotate() applies EXIF orientation; sharp writes no metadata unless asked, so GPS is stripped.
    await sharp(p.path).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true }).toFile(join(outDir, `${n}.jpg`))
    await sharp(p.path).rotate().resize({ width: 480, height: 360, fit: 'cover' })
      .jpeg({ quality: 72, mozjpeg: true }).toFile(join(outDir, `${n}-thumb.jpg`))
  } catch (e) {
    console.warn(`  skipped ${p.file}: ${e.message.split('\n')[0]}${/heic|heif/i.test(p.file) ? ' (export from Photos as JPEG instead of HEIC)' : ''}`)
    continue
  }
  entries.push({
    src: `/media/journeys/${slug}/${n}.jpg`,
    thumb: `/media/journeys/${slug}/${n}-thumb.jpg`,
    center: p.center,
    ...(p.taken ? { taken: p.taken.toISOString() } : {}),
    caption: '',
  })
}

const first = photos[0].taken
const doc = {
  title,
  date: opt.date ?? (first ? first.toISOString().slice(0, 10) : undefined),
  description: '',
  ...(opt.color ? { color: opt.color } : {}),
  photos: entries,
}
const header = `# Photo journey generated by \`npm run photos\` from "${basename(dir)}".\n# Edit title, description and captions freely; photos play in this order on /map.\n`
writeFileSync(ymlPath, header + YAML.stringify(doc, { lineWidth: 0, flowCollectionPadding: false }).replace(/^( +center:)\n +- (.+)\n +- (.+)$/gm, '$1 [$2, $3]'))

console.log(`✓ ${entries.length} photos → content/journeys/${slug}.yml`)
console.log(`  skipped: ${noGps} without GPS, ${privateDropped} inside privacy zones`)
console.log(`  preview: npm run dev, then open /map?focus=journey:${slug}`)
