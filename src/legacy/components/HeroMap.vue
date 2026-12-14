<script setup>
// Slowly animated map behind the landing title. Camera stops come from content/site.yml.
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { createMap, reducedMotion, webglSupported } from '../../lib/map.js'

const props = defineProps({ stops: { type: Array, required: true }, secondsPerStop: { type: Number, default: 14 } })
const el = ref(null)
const failed = ref(false)
let map, timer, i = 0

function fly() {
  const s = props.stops[i % props.stops.length]
  map.flyTo({ center: s.center, zoom: s.zoom, pitch: s.pitch, bearing: s.bearing,
    duration: props.secondsPerStop * 1000 * 0.45, curve: 1.6, essential: false })
  // after arriving, drift slowly around the stop until the next flight
  map.once('moveend', () => {
    if (!map) return
    map.easeTo({ bearing: s.bearing + 25, zoom: s.zoom + 0.4, duration: props.secondsPerStop * 1000 * 0.5, easing: (t) => t })
  })
  i++
}

onMounted(() => {
  if (!webglSupported()) return (failed.value = true)
  const first = props.stops[0]
  map = createMap(el.value, {
    center: first.center, zoom: first.zoom, pitch: first.pitch, bearing: first.bearing,
    interactive: false, attributionControl: { compact: true },
  })
  map.on('error', (e) => { if (!map.loaded() && e?.error?.status !== 404) failed.value = true })
  map.on('load', () => {
    if (reducedMotion() || props.stops.length < 1) return
    i = 1
    timer = setInterval(fly, props.secondsPerStop * 1000)
    map.easeTo({ bearing: first.bearing + 25, duration: props.secondsPerStop * 1000 * 0.9, easing: (t) => t })
  })
})
onBeforeUnmount(() => { clearInterval(timer); map?.remove(); map = null })
</script>

<template>
  <div class="hero-map" :class="{ failed }">
    <div ref="el" class="map" aria-hidden="true" />
    <div class="shade" />
  </div>
</template>

<style scoped>
.hero-map { position: fixed; inset: 0; z-index: 0; background: var(--page-bg) center / cover no-repeat, #121212; }
.map { position: absolute; inset: 0; }
.failed .map { display: none; }
.shade { position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse at center, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.55) 100%); }
.hero-map :deep(.maplibregl-ctrl-bottom-right) { z-index: 3; }
</style>
