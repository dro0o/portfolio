<script setup>
// Night-sky backdrop: a few hundred twinkling stars on a canvas behind the transparent globe.
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { reducedMotion } from '../../lib/map.js'

const canvas = ref(null)
let raf, stars = [], ctx, w = 0, h = 0, dpr = 1

function resize() {
  const c = canvas.value
  dpr = Math.min(2, window.devicePixelRatio || 1)
  w = c.clientWidth; h = c.clientHeight
  c.width = w * dpr; c.height = h * dpr
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const n = Math.round((w * h) / 5200)
  stars = Array.from({ length: n }, () => ({
    x: rnd() * w, y: rnd() * h, r: rnd() < 0.1 ? 1.3 : rnd() < 0.5 ? 0.9 : 0.6,
    phase: rnd() * Math.PI * 2, speed: 0.4 + rnd() * 1.2,
  }))
  draw(0)
}

function draw(t) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  for (const s of stars) {
    const a = reducedMotion() ? 0.6 : 0.2 + 0.75 * (0.5 + 0.5 * Math.sin(s.phase + (t / 1000) * s.speed))
    ctx.globalAlpha = a
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill()
  }
  ctx.globalAlpha = 1
}

function loop(t) {
  if (!document.hidden) draw(t)
  raf = requestAnimationFrame(loop)
}

onMounted(() => {
  ctx = canvas.value.getContext('2d')
  resize()
  window.addEventListener('resize', resize)
  if (!reducedMotion()) raf = requestAnimationFrame(loop)
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) })
</script>

<template>
  <canvas ref="canvas" class="star-sky" aria-hidden="true" />
</template>

<style scoped>
.star-sky { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 0;
  background: radial-gradient(ellipse at 62% 45%, #0b1426 0%, #060a14 45%, #03050a 100%); }
</style>
