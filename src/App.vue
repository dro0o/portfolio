<script setup>
import { contentErrors } from './content/index.js'
</script>

<template>
  <v-app class="app-root">
    <v-container v-if="contentErrors.length" class="pt-8">
      <v-alert type="error" variant="tonal" title="Content problem in /content">
        <pre class="content-errors">{{ contentErrors.join('\n') }}</pre>
      </v-alert>
    </v-container>
    <router-view v-else />
  </v-app>
</template>

<style>
.content-errors { white-space: pre-wrap; font-size: 13px; }
.app-root { background: #03050a !important; }
</style>
