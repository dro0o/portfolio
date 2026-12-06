<script setup>
// GIF-style looping preview: only loads/plays while on screen; poster only for reduced motion.
import { ref, onMounted, onBeforeUnmount } from 'vue'
const props = defineProps({ src: String, poster: String, label: String })
const video = ref(null)
const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !props.src
let io
onMounted(() => {
  if (still || !video.value) return
  io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting) video.value.play().catch(() => {})
    else video.value.pause()
  }, { threshold: 0.25 })
  io.observe(video.value)
})
onBeforeUnmount(() => io?.disconnect())
</script>

<template>
  <img v-if="still" :src="poster" :alt="label" class="media" loading="lazy" />
  <video v-else ref="video" :src="src" :poster="poster" :aria-label="label"
    class="media" muted loop playsinline preload="none" />
</template>

<style scoped>
.media { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; background: #000; }
</style>
