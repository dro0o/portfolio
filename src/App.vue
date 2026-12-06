<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from './components/AppHeader.vue'
import { contentErrors } from './content/index.js'

const route = useRoute()
// Home and Map draw their own full-screen map; other pages get the photo backdrop.
const fullBleed = computed(() => ['home', 'map'].includes(route.name))
</script>

<template>
  <v-app :class="{ 'page-backdrop': !fullBleed }">
    <AppHeader :solid="route.name === 'map'" />
    <v-main>
      <v-container v-if="contentErrors.length" class="pt-8">
        <v-alert type="error" variant="tonal" title="Content problem in /content">
          <pre class="content-errors">{{ contentErrors.join('\n') }}</pre>
        </v-alert>
      </v-container>
      <router-view v-else />
    </v-main>
  </v-app>
</template>

<style>
.content-errors { white-space: pre-wrap; font-size: 13px; }
</style>
