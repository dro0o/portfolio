<script setup>
import content from '../content/index.js'
import { track } from '../lib/analytics.js'
const icons = { email: 'mdi-email', phone: 'mdi-phone', github: 'mdi-github', linkedin: 'mdi-linkedin', youtube: 'mdi-youtube', website: 'mdi-web' }
const { contact } = content.site
</script>

<template>
  <div class="d-flex justify-center flex-wrap ga-1">
    <v-btn v-for="c in contact" :key="c.url" :href="c.url" :icon="icons[c.type]" :aria-label="c.label"
      :target="c.url.startsWith('http') ? '_blank' : undefined" rel="noopener" size="large" class="gradient-hover"
      @click="track('contact', { type: c.type })" />
  </div>
</template>
