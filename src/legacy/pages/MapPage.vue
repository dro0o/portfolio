<script setup>
// Explore projects, career and photo journeys on one map. All data comes from /content.
import { ref, reactive, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import content from '../../content/index.js'
import { createMap, maplibregl, point, collection, along, reducedMotion, webglSupported } from '../../lib/map.js'
import { formatted } from '../../lib/dates.js'

const route = useRoute()
const router = useRouter()
const { smAndDown } = useDisplay()
const { projects, resume, journeys, site } = content
const C = { project: site.theme.primary, career: site.theme.secondary, journey: '#FFB347' }

// ── Data → GeoJSON ───────────────────────────────────────────────────────────
// "Mar 2016 - Feb 2017" → 2016.17 (start month/year) so roles sort in order on the career path
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec'
const year = (s) => {
  const m = String(s ?? '').match(/(?:([A-Za-z]{3})[a-z]*\.?\s+)?(\d{4})/)
  if (!m) return 0
  const mon = m[1] ? MONTHS.indexOf(m[1].toLowerCase()) / 3 : 0
  return Number(m[2]) + (mon > 0 ? mon / 12 : 0)
}
const projectPts = projects.filter((p) => p.location).map((p) =>
  point(p.location.center, { kind: 'project', id: p.id, title: p.title, label: p.location.label }))
const careerItems = [
  ...resume.education.map((e) => ({ title: e.degree, org: e.school, when: e.detail, y: year(e.detail), loc: e.location })),
  ...resume.experience.map((x) => ({ title: x.role, org: x.org, when: formatted(x.dates), y: year(x.dates), loc: x.location })),
].filter((c) => c.loc).sort((a, b) => a.y - b.y)
const careerPts = careerItems.map((c, i) =>
  point(c.loc.center, { kind: 'career', id: `career-${i}`, title: c.title, org: c.org, when: c.when, label: c.loc.label }))
const careerLine = careerItems.length > 1
  ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: careerItems.map((c) => c.loc.center) }, properties: {} }]
  : []

const layers = reactive({ projects: true, career: true, journeys: true })
const panelOpen = ref(!smAndDown.value)
const failed = ref(false)
const playing = ref(null) // journey id
const el = ref(null)
let map, raf, photoPopup

const allCoords = computed(() => [
  ...(layers.projects ? projectPts.map((f) => f.geometry.coordinates) : []),
  ...(layers.career ? careerPts.map((f) => f.geometry.coordinates) : []),
  ...(layers.journeys ? journeys.flatMap((j) => j.photos.map((p) => p.center)) : []),
])

function fitTo(coords, opts = {}) {
  if (!map || !coords.length) return
  const b = coords.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0]))
  map.fitBounds(b, { padding: smAndDown.value ? 50 : { top: 80, bottom: 80, left: 360, right: 80 }, maxZoom: 9, duration: reducedMotion() ? 0 : 1200, ...opts })
}

// ── Popups (built as DOM so content text is never parsed as HTML) ────────────
function popupNode({ heading, lines = [], linkText, onLink, img }) {
  const div = document.createElement('div')
  div.className = 'map-popup'
  if (img) { const i = document.createElement('img'); i.src = img; i.alt = heading ?? ''; div.append(i) }
  if (heading) { const h = document.createElement('strong'); h.textContent = heading; div.append(h) }
  for (const l of lines.filter(Boolean)) { const p = document.createElement('div'); p.textContent = l; div.append(p) }
  if (linkText) {
    const a = document.createElement('a'); a.href = '#'; a.textContent = linkText
    a.onclick = (e) => { e.preventDefault(); onLink() }
    div.append(a)
  }
  return div
}
function openPopup(feature) {
  const p = feature.properties
  const node = p.kind === 'project'
    ? popupNode({ heading: p.title, lines: [p.label], linkText: 'View project →', onLink: () => router.push(`/projects#${p.id}`) })
    : p.kind === 'career'
      ? popupNode({ heading: p.title, lines: [p.org, p.when, p.label] })
      : popupNode({ heading: p.caption || p.journey, lines: [p.taken && new Date(p.taken).toLocaleDateString()], img: p.thumb || p.src })
  photoPopup?.remove()
  photoPopup = new maplibregl.Popup({ offset: 12, maxWidth: '280px' }).setLngLat(feature.geometry.coordinates).setDOMContent(node).addTo(map)
}

// ── Journeys ─────────────────────────────────────────────────────────────────
const journeyPhotos = journeys.flatMap((j) => j.photos.map((ph, i) =>
  point(ph.center, { kind: 'photo', journey: j.title, jid: j.id, i, src: ph.src, thumb: ph.thumb ?? '', caption: ph.caption ?? '', taken: ph.taken ?? '' })))
const journeyLines = journeys.filter((j) => j.photos.length > 1).map((j) => ({
  type: 'Feature', properties: { id: j.id, color: j.color ?? C.journey },
  geometry: { type: 'LineString', coordinates: j.photos.map((p) => p.center) } }))

function stopJourney() {
  cancelAnimationFrame(raf)
  playing.value = null
  map?.getSource('trace')?.setData(collection([]))
  map?.setLayoutProperty('journey-lines', 'visibility', layers.journeys ? 'visible' : 'none')
}

function playJourney(j) {
  if (!map) return
  stopJourney()
  layers.journeys = true
  playing.value = j.id
  const coords = j.photos.map((p) => p.center)
  fitTo(coords, { maxZoom: 13, duration: 1000 })
  map.setLayoutProperty('journey-lines', 'visibility', 'none')
  const feats = journeyPhotos.filter((f) => f.properties.jid === j.id)
  const duration = reducedMotion() ? 0 : Math.min(40000, Math.max(6000, coords.length * 2500))
  let start, shown = -1
  const frame = (ts) => {
    start ??= ts + 1100 // wait for the camera
    const t = duration ? Math.max(0, (ts - start) / duration) : 1
    const { at, partial, index } = along(coords, t)
    map.getSource('trace').setData(collection([
      { type: 'Feature', properties: { color: j.color ?? C.journey }, geometry: { type: 'LineString', coordinates: partial.length > 1 ? partial : [at, at] } },
      point(at, { head: true, color: j.color ?? C.journey }),
    ]))
    if (index > shown && feats[index]) { shown = index; openPopup(feats[index]) }
    if (t < 1 && playing.value === j.id) raf = requestAnimationFrame(frame)
    else if (playing.value === j.id) playing.value = null
  }
  raf = requestAnimationFrame(frame)
}

// ── Map setup ────────────────────────────────────────────────────────────────
onMounted(() => {
  if (!webglSupported()) return (failed.value = true)
  map = createMap(el.value, { center: [-40, 30], zoom: 1.6 })
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')
  map.on('error', (e) => { if (!map.isStyleLoaded() && !map.loaded() && e?.error?.status !== 404) failed.value = true })
  map.on('load', () => {
    failed.value = false
    map.addSource('projects', { type: 'geojson', data: collection(projectPts) })
    map.addSource('career', { type: 'geojson', data: collection(careerPts) })
    map.addSource('career-line', { type: 'geojson', data: collection(careerLine) })
    map.addSource('journey-lines', { type: 'geojson', data: collection(journeyLines) })
    map.addSource('photos', { type: 'geojson', data: collection(journeyPhotos) })
    map.addSource('trace', { type: 'geojson', data: collection([]) })

    map.addLayer({ id: 'career-line', type: 'line', source: 'career-line',
      paint: { 'line-color': C.career, 'line-width': 2, 'line-opacity': 0.7, 'line-dasharray': [2, 2] } })
    map.addLayer({ id: 'journey-lines', type: 'line', source: 'journey-lines',
      paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.6 } })
    map.addLayer({ id: 'trace-line', type: 'line', source: 'trace', filter: ['==', '$type', 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': 4 } })
    map.addLayer({ id: 'photos', type: 'circle', source: 'photos',
      paint: { 'circle-radius': 5, 'circle-color': C.journey, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } })
    map.addLayer({ id: 'trace-head', type: 'circle', source: 'trace', filter: ['==', '$type', 'Point'],
      paint: { 'circle-radius': 8, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })
    map.addLayer({ id: 'career', type: 'circle', source: 'career',
      paint: { 'circle-radius': 8, 'circle-color': C.career, 'circle-stroke-color': '#111', 'circle-stroke-width': 2 } })
    map.addLayer({ id: 'projects', type: 'circle', source: 'projects',
      paint: { 'circle-radius': 9, 'circle-color': C.project, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })

    for (const id of ['projects', 'career', 'photos']) {
      map.on('click', id, (e) => openPopup(e.features[0]))
      map.on('mouseenter', id, () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', id, () => (map.getCanvas().style.cursor = ''))
    }
    applyVisibility()
    applyFocus() || fitTo(allCoords.value, { duration: 0 })
  })
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); map?.remove(); map = null })

function applyVisibility() {
  if (!map?.isStyleLoaded()) return
  const vis = (on) => (on ? 'visible' : 'none')
  map.setLayoutProperty('projects', 'visibility', vis(layers.projects))
  map.setLayoutProperty('career', 'visibility', vis(layers.career))
  map.setLayoutProperty('career-line', 'visibility', vis(layers.career))
  for (const id of ['photos', 'trace-line', 'trace-head']) map.setLayoutProperty(id, 'visibility', vis(layers.journeys))
  map.setLayoutProperty('journey-lines', 'visibility', vis(layers.journeys && !playing.value))
}
watch(layers, applyVisibility)

// /map?focus=project:<id>  or  /map?focus=journey:<id>
function applyFocus() {
  const [kind, id] = String(route.query.focus ?? '').split(':')
  if (kind === 'project') {
    const f = projectPts.find((p) => p.properties.id === id)
    if (!f) return false
    layers.projects = true
    map.jumpTo({ center: f.geometry.coordinates, zoom: 5 })
    openPopup(f)
    return true
  }
  if (kind === 'journey') {
    const j = journeys.find((x) => x.id === id)
    if (!j) return false
    playJourney(j)
    return true
  }
  return false
}
</script>

<template>
  <div class="map-page">
    <div ref="el" class="map" />

    <v-card v-if="failed" class="glass-card fallback">
      <v-card-text>The map couldn't load here (WebGL or the map tiles are unavailable).</v-card-text>
    </v-card>

    <v-card class="panel glass-card" :class="{ collapsed: !panelOpen }">
      <div class="d-flex align-center px-3 pt-2">
        <h2 class="panel-title">Map</h2>
        <v-spacer />
        <v-btn :icon="panelOpen ? 'mdi-chevron-up' : 'mdi-layers'" size="small" :aria-label="panelOpen ? 'Hide panel' : 'Show layers'"
          @click="panelOpen = !panelOpen" />
      </div>
      <v-expand-transition>
        <div v-show="panelOpen" class="px-3 pb-3">
          <v-switch v-model="layers.projects" :color="C.project" density="compact" hide-details inset
            :label="`Projects (${projectPts.length})`" />
          <v-switch v-model="layers.career" :color="C.career" density="compact" hide-details inset
            :label="`Education & career (${careerPts.length})`" />
          <v-switch v-model="layers.journeys" :color="C.journey" density="compact" hide-details inset
            :label="`Photo journeys (${journeys.length})`" />

          <template v-if="journeys.length">
            <v-divider class="my-2" />
            <v-list density="compact" bg-color="transparent" class="journeys">
              <v-list-item v-for="j in journeys" :key="j.id" :title="j.title"
                :subtitle="[j.date, `${j.photos.length} photos`].filter(Boolean).join(' · ')" @click="playJourney(j)">
                <template #append>
                  <v-icon :icon="playing === j.id ? 'mdi-stop-circle-outline' : 'mdi-play-circle-outline'"
                    @click.stop="playing === j.id ? stopJourney() : playJourney(j)" />
                </template>
              </v-list-item>
            </v-list>
          </template>
          <p v-else class="hint">Photo journeys appear here once you add them (see README → Photo journeys).</p>
          <v-btn block variant="tonal" size="small" class="mt-2" prepend-icon="mdi-fit-to-screen" @click="fitTo(allCoords)">
            Show everything
          </v-btn>
        </div>
      </v-expand-transition>
    </v-card>
  </div>
</template>

<style scoped>
.map-page { position: relative; height: calc(100dvh - 48px); }
.map { position: absolute; inset: 0; }
.panel { position: absolute; top: 12px; left: 12px; width: 300px; max-width: calc(100% - 24px); max-height: calc(100% - 24px);
  overflow: auto; z-index: 2; background: rgba(16, 16, 16, 0.82) !important; }
.panel-title { font-family: var(--font-display); font-size: 20px; font-weight: 400; }
.journeys { max-height: 34vh; overflow: auto; }
.hint { font-size: 13px; opacity: 0.75; margin: 8px 0 0; }
.fallback { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 3; }
.map-page :deep(.map-popup) { display: flex; flex-direction: column; gap: 2px; font-size: 13px; }
.map-page :deep(.map-popup img) { width: 100%; max-height: 180px; object-fit: cover; border-radius: 6px; margin-bottom: 6px; }
.map-page :deep(.map-popup strong) { font-size: 14px; }
.map-page :deep(.map-popup a) { color: var(--brand-2); margin-top: 4px; text-decoration: none; }
</style>
