<script setup>
import HeroMap from '../components/HeroMap.vue'
import content from '../../content/index.js'
const { hero } = content.site
</script>

<template>
  <div class="home">
    <HeroMap :stops="hero.stops" :seconds-per-stop="hero.seconds_per_stop" />
    <section class="hero">
      <h1 class="hero-title">{{ hero.title }}</h1>
      <ul class="values">
        <li v-for="v in hero.values" :key="v">{{ v }}</li>
      </ul>
      <v-btn to="/map" variant="outlined" rounded="pill" class="mt-10 explore gradient-hover" prepend-icon="mdi-map-search">
        Explore the map
      </v-btn>
    </section>
  </div>
</template>

<style scoped>
.home { position: relative; min-height: calc(100vh - 48px); }
.hero { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center;
  padding: 9vh 24px 40px; text-align: center; pointer-events: none; }
.hero > * { pointer-events: auto; }
.hero-title { font-family: var(--font-display); font-size: clamp(40px, 7vw, 84px); line-height: 1.15; color: #fff;
  text-shadow: 0 0 2px rgba(30,30,30,.9), 0 2px 18px rgba(0,0,0,.6); }
.values { list-style: none; display: flex; flex-wrap: wrap; justify-content: center; gap: 2vh 5vw;
  padding: 0; margin-top: 4vh; max-width: 1000px; }
.values li { font-family: var(--font-display); font-size: clamp(20px, 2.2vw, 26px); color: rgba(255,255,255,.92);
  text-shadow: 0 0 2px rgba(80,80,80,.9), 0 2px 10px rgba(0,0,0,.7); }
.explore { text-transform: none; letter-spacing: 0; color: #fff; background: rgba(0,0,0,.35); }
</style>
