<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useDisplay } from 'vuetify'
import content from '../../content/index.js'

defineProps({ solid: Boolean })
const { site } = content
const { mdAndDown } = useDisplay()
const scrolled = ref(false)
const onScroll = () => (scrolled.value = window.scrollY > 20)
onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<template>
  <v-app-bar
    density="compact"
    :elevation="scrolled || solid ? 4 : 0"
    :color="scrolled || solid ? 'rgba(23,23,23,0.85)' : 'rgba(23,23,23,0.2)'"
    class="app-bar"
  >
    <router-link to="/" class="brand" :aria-label="`${site.name}: home`">
      <img :src="site.logo" alt="" class="brand-logo" />
      <span class="brand-name gradient-hover">{{ site.name }}</span>
    </router-link>
    <v-spacer />
    <template v-for="item in site.nav" :key="item.to">
      <v-btn v-if="mdAndDown" :to="item.to" :icon="item.icon" :aria-label="item.label" class="gradient-hover" />
      <v-btn v-else :to="item.to" class="nav-btn gradient-hover">{{ item.label }}</v-btn>
    </template>
  </v-app-bar>
</template>

<style scoped>
.app-bar { backdrop-filter: blur(6px); transition: background-color 0.3s; }
.brand { display: flex; align-items: center; gap: 14px; padding: 0 16px; color: inherit; text-decoration: none; }
.brand-logo { height: 25px; }
.brand-name { font-family: var(--font-display); font-size: clamp(15px, 2.2vw, 25px); padding: 2px 8px; border-radius: 4px; white-space: nowrap; }
@media (max-width: 600px) { .brand { gap: 6px; padding: 0 8px; } }
@media (max-width: 359px) { .brand-name { display: none; } }
.nav-btn { text-transform: none; font-weight: 600; font-size: 15px; letter-spacing: 0; margin-left: 12px; }
</style>
