#!/usr/bin/env node
// Regenerates the project region outlines in content/regions/ from public-domain map data
// (Natural Earth via world-atlas, US Census via us-atlas; NPS and OpenStreetMap boundaries saved in scripts/regions-src).
// Run: npm run regions
// Each file is a GeoJSON Feature; projects.yml refers to it by file name (region.geojson).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { feature, merge } from 'topojson-client'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const load = (p) => JSON.parse(readFileSync(require.resolve(p), 'utf8'))
const world = load('world-atlas/countries-50m.json')
const world10 = load('world-atlas/countries-10m.json')
const states = load('us-atlas/states-10m.json')

// Douglas-Peucker on a closed ring (split in half so the endpoints differ)
function dp(pts, eps) {
  if (pts.length < 3) return pts
  let dmax = 0, idx = 0; const a = pts[0], b = pts[pts.length - 1]
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-9
  for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / L; if (d > dmax) { dmax = d; idx = i } }
  return dmax > eps ? [...dp(pts.slice(0, idx + 1), eps).slice(0, -1), ...dp(pts.slice(idx), eps)] : [a, b]
}
const ring = (r, eps) => { const m = Math.floor(r.length / 2); const out = [...dp(r.slice(0, m + 1), eps).slice(0, -1), ...dp(r.slice(m), eps)]; return out.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]) }
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
function simplify(geom, eps, minArea = 0) {
  const out = polys(geom).map((p) => p.map((r) => ring(r, eps))).filter((p) => p[0].length >= 4)
    .filter((p) => { const xs = p[0].map((c) => c[0]), ys = p[0].map((c) => c[1]); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) >= minArea })
  return { type: 'MultiPolygon', coordinates: out }
}
const country = (name, topo = world) => topo.objects.countries.geometries.find((g) => g.properties.name === name)
const state = (name) => feature(states, states.objects.states).features.find((f) => f.properties.name === name)

const AFRICA = ['Algeria','Angola','Benin','Botswana','Burkina Faso','Burundi','Cameroon','Cabo Verde','Central African Rep.','Chad','Comoros','Congo','Dem. Rep. Congo',"Côte d'Ivoire",'Djibouti','Egypt','Eq. Guinea','Eritrea','eSwatini','Ethiopia','Gabon','Gambia','Ghana','Guinea','Guinea-Bissau','Kenya','Lesotho','Liberia','Libya','Madagascar','Malawi','Mali','Mauritania','Mauritius','Morocco','Mozambique','Namibia','Niger','Nigeria','Rwanda','São Tomé and Principe','Senegal','Seychelles','Sierra Leone','Somalia','Somaliland','South Africa','S. Sudan','Sudan','Tanzania','Togo','Tunisia','Uganda','W. Sahara','Zambia','Zimbabwe']
// Mainland and large islands are simplified coarsely; the island nations would vanish at that
// tolerance (or under the minimum-area filter), so they are added back at a fine tolerance.
const AFRICA_ISLANDS = ['Cabo Verde', 'Comoros', 'Mauritius', 'Seychelles', 'São Tomé and Principe']
function africa() {
  const main = simplify(merge(world, world.objects.countries.geometries.filter((g) => AFRICA.includes(g.properties.name) && !AFRICA_ISLANDS.includes(g.properties.name))), 0.12, 0.5)
  const islands = AFRICA_ISLANDS.flatMap((n) => {
    const geom = feature(world, country(n)).geometry
    if (!geom) throw new Error(`world-atlas has no country named ${n}`)
    return simplify(geom, 0.004).coordinates
  })
  return { type: 'MultiPolygon', coordinates: [...main.coordinates, ...islands] }
}

const NOT_US50 = ['Puerto Rico', 'United States Virgin Islands', 'Guam', 'Commonwealth of the Northern Mariana Islands', 'American Samoa']
// the 50 states and DC; no polygon crosses the antimeridian (the far-west Aleutians are separate islands at +179°)
const us50 = merge(states, states.objects.states.geometries.filter((g) => !NOT_US50.includes(g.properties.name)))
// NPS Land Resources Division boundary for GLAC, generalized to ~100 m by the NPS ArcGIS service
const glacier = JSON.parse(readFileSync(join(root, 'scripts', 'regions-src', 'glacier-np.json'), 'utf8'))

// Saved boundaries in scripts/regions-src: Zürich city limits from OpenStreetMap (© OpenStreetMap contributors,
// ODbL) and the Bay Area from US Census counties, each generalized to ~50-150 m
const cityFile = (f) => JSON.parse(readFileSync(join(root, 'scripts', 'regions-src', f), 'utf8'))

// FIFA member associations, approximated by country/territory outlines. Excluded: places with no
// FIFA member of their own (Greenland, Monaco, Vatican, Micronesia, Kiribati, ...), uninhabited
// territories and Antarctica. England, Scotland, Wales and Northern Ireland share the UK outline.
const NOT_FIFA = ['Antarctica', 'Ashmore and Cartier Is.', 'Br. Indian Ocean Ter.', 'Falkland Is.', 'Fr. S. Antarctic Lands', 'Greenland',
  'Heard I. and McDonald Is.', 'Indian Ocean Ter.', 'Kiribati', 'Marshall Is.', 'Micronesia', 'Monaco', 'N. Cyprus', 'N. Mariana Is.', 'Nauru',
  'Niue', 'Norfolk Island', 'Palau', 'Pitcairn Is.', 'S. Geo. and the Is.', 'Saint Helena', 'Sint Maarten', 'St-Barthélemy', 'St-Martin',
  'St. Pierre and Miquelon', 'Vatican', 'W. Sahara', 'Wallis and Futuna Is.']
function fifaMembers() {
  const keep = world.objects.countries.geometries.filter((g) => !NOT_FIFA.includes(g.properties.name))
  // one polygon list, country by country, so the outline layer also draws the borders between members
  return { type: 'MultiPolygon', coordinates: keep.flatMap((g) => {
    const geom = feature(world, g).geometry
    const coarse = simplify(geom, 0.2, 0.3).coordinates
    if (coarse.length) return coarse
    // small island members would vanish at this tolerance: keep their largest island, finely
    const fine = simplify(geom, 0.01).coordinates
    return fine.length ? [fine.reduce((a, b) => (b[0].length > a[0].length ? b : a))] : []
  }).map((p) => p.map((r) => r.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]))) }
}

const NE = 'Natural Earth (world-atlas)', CENSUS = 'US Census (us-atlas)', NPS = 'National Park Service', OSM = '© OpenStreetMap contributors (ODbL)'
const regions = {
  'africa': { name: 'Africa', source: NE, geometry: africa() },
  'usa': { name: 'United States', source: CENSUS, geometry: simplify(us50, 0.003, 0.005) },
  'california': { name: 'California', source: CENSUS, geometry: simplify(state('California').geometry, 0.004, 0.001) },
  'wisconsin': { name: 'Wisconsin', source: CENSUS, geometry: simplify(state('Wisconsin').geometry, 0.004, 0.001) },
  'north-dakota': { name: 'North Dakota', source: CENSUS, geometry: simplify(state('North Dakota').geometry, 0.004) },
  'malawi': { name: 'Malawi', source: NE, geometry: simplify(feature(world, country('Malawi')).geometry, 0.02) },
  'south-africa': { name: 'South Africa', source: 'Natural Earth 1:10m (world-atlas)', geometry: simplify(feature(world10, country('South Africa', world10)).geometry, 0.006, 0.05) },
  // the nine Bay Area counties (Alameda, Contra Costa, Marin, Napa, San Francisco, San Mateo, Santa Clara,
  // Solano, Sonoma) dissolved into one outline, from Census 1:500k cartographic counties (shoreline-clipped)
  'bay-area': { name: 'San Francisco Bay Area', source: 'US Census 1:500k counties', geometry: cityFile('bay-area.json') },
  // scripts/regions-src/san-jose.json (San Jose city limits) is kept for reference; add a 'san-jose' entry to use it
  'zurich': { name: 'Zürich', source: OSM, geometry: cityFile('zurich.json') },
  // Roseville city limits (OSM relation 114484, via Nominatim), the portfolio site's own project
  'roseville': { name: 'Roseville, CA', source: OSM, geometry: cityFile('roseville.json') },
  'fifa-members': { name: 'FIFA member associations', source: NE, geometry: fifaMembers() },
  'glacier-np': { name: 'Glacier National Park', source: NPS, geometry: { type: 'MultiPolygon', coordinates: [glacier.coordinates] } },
}
// footprints are large and only drawn when their project is selected, so the site loads them on demand
const FOOTPRINTS = ['fifa-members']
for (const d of ['regions', 'footprints']) mkdirSync(join(root, 'content', d), { recursive: true })
for (const [id, r] of Object.entries(regions)) {
  const f = { type: 'Feature', properties: { id, name: r.name, source: r.source }, geometry: r.geometry }
  const dir = FOOTPRINTS.includes(id) ? 'footprints' : 'regions'
  writeFileSync(join(root, 'content', dir, `${id}.geojson`), JSON.stringify(f) + '\n')
  console.log(`content/${dir}/${id}.geojson  ${JSON.stringify(f).length} bytes`)
}
