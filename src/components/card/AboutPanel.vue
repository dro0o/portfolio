<script setup>
import { marked } from 'marked'
import ContactLinks from '../ContactLinks.vue'
import content from '../../content/index.js'
import { computed } from 'vue'
import { ui, playTrip } from '../../state/ui.js'

const { about, site } = content
const trips = about.trips ?? []
const years = (t) => { const a = t.start.slice(0, 4), b = t.end.slice(0, 4); return a === b ? a : `${a}–${b.slice(2)}` }
const active = computed(() => trips.find((t) => t.id === ui.trip))
function choose(t) {
  playTrip(t.id) // choosing the playing trip again replays it
  ui.sheetOpen = false // phones: lower the sheet so the globe shows
}
const html = about.paragraphs.map((p) => marked.parseInline(p))
// internal Markdown links (/projects, /resume) switch the card's tab instead of reloading
function onClick(e) {
  const href = e.target.closest('a')?.getAttribute('href')
  const tab = { '/projects': 'projects', '/resume': 'resume', '/who': 'about' }[href?.split('#')[0]]
  if (tab) { e.preventDefault(); ui.tab = tab }
}
</script>

<template>
  <div class="about prose" @click="onClick">
    <header class="tagline">
      <img v-if="about.photo" :src="about.photo" :alt="about.photo_caption" class="photo" />
      <div class="min-w-0">
        <h1 class="tagline-lead">{{ site.name }}</h1>
        <div v-if="about.tagline.length" class="tagline-rest-wrap">
          <ul class="tagline-rest"><li v-for="t in about.tagline" :key="t">{{ t }}</li></ul>
        </div>
      </div>
    </header>
    <p v-for="(p, i) in html" :key="i" class="mb-3" v-html="p" />
    <p v-if="about.closing" class="closing">{{ about.closing }}</p>

    <section v-if="trips.length" class="trips" aria-label="Trips on the globe">
      <h2 class="trips-title">Trips on the globe</h2>
      <div class="trip-list">
        <button v-for="t in trips" :key="t.id" class="trip" :class="{ 'brand-on': ui.trip === t.id }"
          :aria-pressed="ui.trip === t.id" @click="choose(t)">
          <v-icon :icon="ui.trip === t.id ? 'mdi-replay' : 'mdi-play'" size="16" />
          <span class="trip-year">{{ years(t) }}</span>
          <span class="trip-name">{{ t.title }}</span>
        </button>
      </div>
      <p v-if="active?.summary" class="trip-summary">
        {{ active.summary }}
        <button class="trip-stop" @click="ui.trip = null">Stop</button>
      </p>
    </section>
    <ContactLinks class="mt-2" />
  </div>
</template>

<style scoped>
.about { font-size: 14.5px; line-height: 1.6; color: #fff; }
.tagline { display: flex; gap: 14px; align-items: center; margin: 0 0 14px; padding-bottom: 14px; border-bottom: 1px solid rgba(255,255,255,.18); }
.photo { width: 76px; height: 76px; border-radius: 50%; object-fit: cover; object-position: top; flex: none; border: 2px solid rgba(255,255,255,.25); }
.tagline-lead { margin: 0; font-family: inherit; font-size: 21px; font-weight: 600; line-height: 1.25; letter-spacing: -0.01em; }
.tagline-rest-wrap { overflow: hidden; margin-top: 4px; }
.tagline-rest { list-style: none; padding: 0; margin: 0 0 0 -16px; display: flex; flex-wrap: wrap; row-gap: 1px; font-size: 12.5px; color: rgba(255,255,255,.75); }
.tagline-rest li { white-space: nowrap; }
.tagline-rest li::before { content: '·'; display: inline-block; width: 16px; text-align: center; font-weight: 700; color: rgba(255,255,255,.45); }
.closing { font-style: italic; color: rgba(255,255,255,.8); }
.trips { margin: 14px 0 6px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,.12); }
.trips-title { font-family: inherit; font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: rgba(255,255,255,.55); margin: 0 0 8px; }
.trip-list { display: flex; flex-direction: column; gap: 6px; }
.trip { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 10px; border-radius: 10px; text-align: left; font-size: 13.5px;
  color: #fff; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1); transition: background .15s, border-color .15s; }
.trip:hover { background: rgba(255,255,255,.09); border-color: rgba(255,255,255,.25); }
.trip-year { font-variant-numeric: tabular-nums; opacity: .7; flex: none; width: 4.6em; } /* fits '2017–18', so titles line up */
.trip.brand-on .trip-year { opacity: .85; }
.trip-name { flex: 1; min-width: 0; }
.trip-summary { margin: 8px 2px 0; font-size: 13px; line-height: 1.5; color: rgba(255,255,255,.85); }
.trip-stop { margin-left: 6px; font-size: 12px; color: #8fd4ff; text-decoration: underline; }
.min-w-0 { min-width: 0; }
</style>
