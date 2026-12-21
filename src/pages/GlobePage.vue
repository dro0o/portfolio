<script setup>
// v3: the whole site is this page. /who, /projects and /resume open the card's tabs;
// a hash (/projects#glacier-social, /resume#job-...) selects an item on the card and globe.
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import StarSky from '../components/globe/StarSky.vue'
import GlobeStage from '../components/globe/GlobeStage.vue'
import LayerChips from '../components/globe/LayerChips.vue'
import TimelineDock from '../components/globe/TimelineDock.vue'
import InfoCard from '../components/card/InfoCard.vue'
import content from '../content/index.js'
import { ui } from '../state/ui.js'

const route = useRoute()
const router = useRouter()
const playhead = ref(null)
const tabPath = { about: '/', projects: '/projects', resume: '/resume' }

function fromRoute() {
  ui.tab = route.meta.tab ?? 'about'
  const id = decodeURIComponent(route.hash.slice(1))
  if (id) ui.selected = id
}
fromRoute()
watch(() => route.fullPath, fromRoute)

// URL follows the card: the tab's path, plus the selection as a hash
// (an old /who link keeps its address when the page opens; after that About is /)
watch(() => [ui.tab, ui.selected], ([tab, sel], before) => {
  const path = !before && route.path === '/who' && tab === 'about' ? '/who' : tabPath[tab]
  const hash = sel ? `#${encodeURIComponent(sel)}` : ''
  if (route.path !== path || route.hash !== hash) router.replace({ path, hash })
  const label = { about: '', projects: 'Projects · ', resume: 'Resume · ' }[tab]
  document.title = label + content.site.title
}, { immediate: true }) // immediate: a deep link sets the title too
</script>

<template>
  <div class="globe-page">
    <StarSky />
    <GlobeStage :playhead="playhead" />
    <LayerChips />
    <TimelineDock @playhead="playhead = $event" />
    <InfoCard />
  </div>
</template>

<style scoped>
.globe-page { position: fixed; inset: 0; overflow: hidden; background: #03050a; }
</style>
