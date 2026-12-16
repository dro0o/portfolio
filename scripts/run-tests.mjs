#!/usr/bin/env node
// Runs every test suite and prints a summary. Usage:
//   npm test                     all suites
//   npm test -- unit python      only these
//   npm test -- --skip e2e       all but these
// Suites: unit, integration, python, e2e. Each runs even if an earlier one failed.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const photos = fileURLToPath(new URL('photos/', import.meta.url))
const has = (cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0

const suites = {
  unit: { label: 'Unit (Vitest)', cmd: 'npx', args: ['vitest', 'run', 'tests/unit'], cwd: root },
  integration: { label: 'Integration (Vitest + Vue Test Utils)', cmd: 'npx', args: ['vitest', 'run', 'tests/integration'], cwd: root },
  // --inexact keeps the Photos (osxphotos) packages that `--extra mac` installed in the same environment
  python: { label: 'Photo pipeline (pytest)', cmd: 'uv', args: ['run', '--group', 'dev', '--inexact', 'pytest', '-q'], cwd: photos,
    skip: () => !has('uv') && 'uv is not installed (brew install uv)' },
  e2e: { label: 'End-to-end (Playwright)', cmd: 'npx', args: ['playwright', 'test'], cwd: root },
}

const argv = process.argv.slice(2)
const skipAt = argv.indexOf('--skip')
const skip = skipAt >= 0 ? argv.slice(skipAt + 1) : []
const only = (skipAt >= 0 ? argv.slice(0, skipAt) : argv).filter((a) => !a.startsWith('-'))
for (const name of [...only, ...skip]) if (!suites[name]) { console.error(`Unknown suite "${name}". Suites: ${Object.keys(suites).join(', ')}`); process.exit(2) }

const results = []
for (const [name, s] of Object.entries(suites)) {
  if ((only.length && !only.includes(name)) || skip.includes(name)) continue
  const why = s.skip?.()
  if (why) { results.push([s.label, 'skipped', why]); continue }
  console.log(`\n━━ ${s.label} ━━`)
  const t = Date.now()
  const r = spawnSync(s.cmd, s.args, { cwd: s.cwd, stdio: 'inherit', shell: process.platform === 'win32' })
  results.push([s.label, r.status === 0 ? 'passed' : 'FAILED', `${((Date.now() - t) / 1000).toFixed(1)}s`])
}

console.log('\n━━ Summary ━━')
const w = Math.max(...results.map((r) => r[0].length))
for (const [label, status, note] of results) console.log(`${status === 'passed' ? '✓' : status === 'skipped' ? '–' : '✗'} ${label.padEnd(w)}  ${status}  ${note}`)
process.exit(results.some((r) => r[1] === 'FAILED') ? 1 : 0)
