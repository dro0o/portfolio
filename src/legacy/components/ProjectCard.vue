<script setup>
import LoopVideo from '../../components/LoopVideo.vue'
import content from '../../content/index.js'

const props = defineProps({ project: { type: Object, required: true } })
const { tech, site } = content
const linkIcon = { demo: 'mdi-near-me', github: 'mdi-github', youtube: 'mdi-youtube', report: 'mdi-file-document', website: 'mdi-web' }
const linkLabel = { demo: 'Live demo', github: 'Source on GitHub', youtube: 'Video', report: 'Report', website: 'Website' }
</script>

<template>
  <v-card :id="project.id" class="glass-card project-card">
    <div class="d-flex align-center px-4 pt-3 pb-2">
      <img v-if="site.project_logo" :src="site.project_logo" alt="" class="project-logo" />
      <v-spacer />
      <h2 class="project-title">{{ project.title }}</h2>
    </div>
    <LoopVideo :src="project.media.video" :poster="project.media.poster" :label="project.title" />
    <v-card-text class="summary">{{ project.summary }}</v-card-text>
    <v-card-actions class="px-3">
      <v-tooltip v-for="l in project.links" :key="l.url" :text="linkLabel[l.type]" location="top">
        <template #activator="{ props: tip }">
          <v-btn v-bind="tip" :href="l.url" target="_blank" rel="noopener" :icon="linkIcon[l.type]"
            :aria-label="linkLabel[l.type]" class="gradient-hover" />
        </template>
      </v-tooltip>
      <v-tooltip v-if="project.location" text="Show on map" location="top">
        <template #activator="{ props: tip }">
          <v-btn v-bind="tip" :to="{ path: '/map', query: { focus: `project:${project.id}` } }"
            icon="mdi-map-marker" aria-label="Show on map" class="gradient-hover" />
        </template>
      </v-tooltip>
      <v-spacer />
      <v-tooltip v-for="t in project.tech" :key="t" :text="tech[t].name" location="top">
        <template #activator="{ props: tip }">
          <img v-bind="tip" :src="tech[t].icon" :alt="tech[t].name" class="tech-icon" />
        </template>
      </v-tooltip>
    </v-card-actions>
  </v-card>
</template>

<style scoped>
.project-card { height: 100%; display: flex; flex-direction: column; }
.project-logo { height: 28px; }
.project-title { font-family: var(--font-display); font-size: 20px; font-weight: 400; text-align: right; }
.summary { color: #fff; font-size: 14px; line-height: 1.55; flex-grow: 1; }
.tech-icon { width: 33px; height: 33px; object-fit: contain; margin-left: 6px; }
</style>
