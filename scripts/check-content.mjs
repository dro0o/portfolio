#!/usr/bin/env node
// Validates /content/*.yml against the schema and checks that media files exist.
// Runs automatically before `npm run build`.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'
import { loadContent } from '../src/content/schema.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => {
  try {
    return YAML.parse(readFileSync(join(root, 'content', p), 'utf8'))
  } catch (e) {
    const at = e.linePos?.[0] ? ` (line ${e.linePos[0].line}, column ${e.linePos[0].col})` : ''
    console.error(`✖ content/${p}${at}: ${e.message.split('\n')[0]}`)
    console.error('  Tip: wrap values containing ": " or (inside { }) commas in quotes.')
    process.exit(1)
  }
}
const jdir = join(root, 'content', 'journeys')
const journeys = Object.fromEntries(
  (existsSync(jdir) ? readdirSync(jdir) : []).filter((f) => /\.ya?ml$/.test(f)).map((f) => [f, read(`journeys/${f}`)]),
)
const rdir = join(root, 'content', 'regions')
const regions = Object.fromEntries(
  (existsSync(rdir) ? readdirSync(rdir) : []).filter((f) => f.endsWith('.geojson'))
    .map((f) => [f.replace(/\.geojson$/, ''), JSON.parse(readFileSync(join(rdir, f), 'utf8'))]),
)
const fdir = join(root, 'content', 'footprints')
const footprints = (existsSync(fdir) ? readdirSync(fdir) : []).filter((f) => f.endsWith('.geojson')).map((f) => f.replace(/\.geojson$/, ''))
const raw = { site: read('site.yml'), about: read('about.yml'), tech: read('tech.yml'),
  projects: read('projects.yml'), resume: read('resume.yml'), journeys, regions, footprints }

const { content, errors } = loadContent(raw, (p) => existsSync(join(root, 'public', p)))
if (errors.length) {
  console.error(`✖ ${errors.length} content problem(s):\n  ` + errors.join('\n  '))
  process.exit(1)
}
console.log(`✓ content ok: ${content.projects.length} projects, ${content.resume.experience.length} jobs, ${content.journeys.length} journeys`)
