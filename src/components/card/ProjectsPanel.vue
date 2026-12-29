<script setup>
// Projects as a list; the selected one expands to its preview video, summary, links and tech.
import { watch, nextTick } from 'vue'
import LoopVideo from '../LoopVideo.vue'
import content from '../../content/index.js'
import { ui, select } from '../../state/ui.js'
import { track } from '../../lib/analytics.js'
import { placeLabel } from '../../lib/regions.js'
import { formatRange } from '../../lib/dates.js'

const { projects, tech, site } = content
const linkIcon = { demo: 'mdi-near-me', github: 'mdi-github', youtube: 'mdi-youtube', report: 'mdi-file-document', website: 'mdi-web' }
const linkLabel = { demo: 'Live demo', github: 'Source on GitHub', youtube: 'Video', report: 'Report', website: 'Website' }

watch(() => ui.selected, async (id) => {
  await nextTick()
  document.getElementById(`p-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}, { immediate: true })
</script>

<template>
  <div class="projects">
    <article v-for="p in projects" :id="`p-${p.id}`" :key="p.id" class="proj" :class="{ open: ui.selected === p.id }">
      <button class="row" :aria-expanded="ui.selected === p.id" @click="select(p.id)">
        <img :src="p.media.poster" alt="" class="thumb" loading="lazy" />
        <span class="min-w-0">
          <span class="title">{{ p.title }}</span>
          <span v-if="p.location" class="where"><v-icon :icon="p.scope === 'global' ? 'mdi-earth' : 'mdi-map-marker-outline'" size="13" /> {{ placeLabel(p) }}</span>
        </span>
        <v-icon :icon="ui.selected === p.id ? 'mdi-chevron-up' : 'mdi-chevron-down'" size="18" class="ml-auto" />
      </button>
      <div v-if="ui.selected === p.id" class="body">
        <LoopVideo :src="p.media.video" :poster="p.media.poster" :label="p.title" class="video" />
        <p v-if="p.dates" class="dates">{{ formatRange(p.dates).range }}</p>
        <p class="summary">{{ p.summary }}</p>
        <div class="actions">
          <v-tooltip v-for="l in p.links" :key="l.url" :text="linkLabel[l.type]" location="top">
            <template #activator="{ props: tip }">
              <v-btn v-bind="tip" :href="l.url" target="_blank" rel="noopener" :icon="linkIcon[l.type]" size="small" variant="text" :aria-label="linkLabel[l.type]" class="gradient-hover"
                @click="track('project-link', { project: p.id, type: l.type })" />
            </template>
          </v-tooltip>
          <v-spacer />
          <div class="tech">
            <div v-for="(row, i) in p.techRows" :key="i" class="tech-row">
              <v-tooltip v-for="t in row" :key="t" :text="tech[t].name" location="top">
                <template #activator="{ props: tip }">
                  <img v-bind="tip" :src="tech[t].icon" :alt="tech[t].name" class="tech-icon" />
                </template>
              </v-tooltip>
            </div>
          </div>
        </div>
      </div>
    </article>
    <img v-if="site.project_logo" :src="site.project_logo" alt="" class="mark" />
  </div>
</template>

<style scoped>
.proj { border-radius: 10px; margin-bottom: 6px; background: rgba(255,255,255,.04); border: 1px solid transparent; transition: border-color .2s; }
.proj.open { border-color: rgba(92,199,255,.55); background: rgba(255,255,255,.07); }
.row { display: flex; align-items: center; gap: 10px; width: 100%; padding: 7px 10px 7px 7px; text-align: left; color: #fff; }
.thumb { width: 64px; height: 36px; object-fit: cover; border-radius: 5px; flex: none; background: #000; }
.title { display: block; font-size: 14px; font-weight: 500; }
.where { display: block; font-size: 12px; color: rgba(255,255,255,.6); }
.body { padding: 0 10px 8px; }
.video { border-radius: 8px; overflow: hidden; }
.dates { font-size: 12px; color: rgba(255,255,255,.6); margin: 8px 0 0; font-variant-numeric: tabular-nums; }
.summary { font-size: 13.5px; line-height: 1.55; margin: 8px 0 4px; color: rgba(255,255,255,.92); }
.actions { display: flex; align-items: center; flex-wrap: wrap; gap: 2px; }
.tech { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; margin-left: auto; }
.tech-row { display: flex; justify-content: flex-end; }
.tech-icon { width: 26px; height: 26px; object-fit: contain; margin-left: 6px; }
.mark { display: block; height: 22px; margin: 10px auto 2px; opacity: .5; }
.min-w-0 { min-width: 0; }
</style>
