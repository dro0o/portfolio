<script setup>
// Top-right layer filters. On phones they fold behind one button.
import { ref } from 'vue'
import { ui } from '../../state/ui.js'
import { KIND_COLOR, PROJECT_COLOR } from '../../lib/career.js'

const chips = [
  { key: 'projects', label: 'Projects', swatch: PROJECT_COLOR, icon: 'mdi-shape-polygon-plus' },
  { key: 'career', label: 'Work & Study', swatch: KIND_COLOR.job, icon: 'mdi-briefcase-outline' },
  { key: 'journeys', label: 'Travels', swatch: 'linear-gradient(90deg,#5E5BB8,#1E9A94)', icon: 'mdi-airplane' },
]
const open = ref(false)
</script>

<template>
  <div class="chips" :class="{ open }">
    <button class="fold" :aria-expanded="open" aria-label="Map layers" @click="open = !open">
      <v-icon icon="mdi-layers-outline" size="20" />
    </button>
    <div class="list" role="group" aria-label="Map layers">
      <button v-for="c in chips" :key="c.key" class="chip" :class="{ off: !ui.layers[c.key] }"
        :aria-pressed="ui.layers[c.key]" @click="ui.layers[c.key] = !ui.layers[c.key]">
        <span class="swatch" :style="{ background: c.swatch }" />
        {{ c.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.chips { position: fixed; top: 16px; right: 16px; z-index: 6; display: flex; align-items: flex-start; gap: 8px; }
.list { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.chip, .fold { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 14px; border-radius: 17px;
  background: rgba(10, 14, 24, .72); border: 1px solid rgba(255,255,255,.16); color: #fff; font-size: 13px;
  backdrop-filter: blur(6px); cursor: pointer; transition: opacity .2s, border-color .2s; }
.chip:hover, .fold:hover { border-color: rgba(255,255,255,.4); }
.chip.off { opacity: .45; }
.chip.off .swatch { filter: grayscale(1); }
.swatch { width: 10px; height: 10px; border-radius: 50%; flex: none; }
.fold { display: none; padding: 0; width: 34px; justify-content: center; }
@media (max-width: 760px) {
  .chips { top: 12px; right: 12px; flex-direction: row-reverse; }
  .fold { display: inline-flex; }
  .list { display: none; flex-direction: column; align-items: flex-end; }
  .chips.open .list { display: flex; }
}
</style>
