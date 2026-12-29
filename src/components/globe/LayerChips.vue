<script setup>
// Layer filters: chips at the top right of the screen on wider screens; on phones (docked) one button at the
// top right of the timeline that folds them out.
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { ui } from '../../state/ui.js'
import { track } from '../../lib/analytics.js'
import { KIND_COLOR, PROJECT_COLOR } from '../../lib/career.js'

const chips = [
  { key: 'projects', label: 'Projects', swatch: PROJECT_COLOR, icon: 'mdi-shape-polygon-plus' },
  { key: 'career', label: 'Work & Study', swatch: KIND_COLOR.job, icon: 'mdi-briefcase-outline' },
  { key: 'journeys', label: 'Travels', swatch: 'linear-gradient(90deg,#0B78B8,#8DF8CB)', icon: 'mdi-airplane' },
]
defineProps({ docked: { type: Boolean, default: false } })
const open = ref(false)

// the folded menu closes when you tap or click anywhere else, tab away from it, or press Escape
const root = ref(null)
const outside = (e) => { if (open.value && !root.value?.contains(e.target)) open.value = false }
const escape = (e) => { if (e.key === 'Escape') open.value = false }
const leave = (e) => { if (!root.value?.contains(e.relatedTarget)) open.value = false }
onMounted(() => { document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', escape) })
onBeforeUnmount(() => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape) })
</script>

<template>
  <div ref="root" class="chips" :class="{ open, docked }" @focusout="leave">
    <button class="fold" :aria-expanded="open" aria-label="Map layers" @click="open = !open">
      <v-icon icon="mdi-layers-outline" size="20" />
    </button>
    <div class="list" role="group" aria-label="Map layers">
      <button v-for="c in chips" :key="c.key" class="chip" :class="{ off: !ui.layers[c.key] }"
        :aria-pressed="ui.layers[c.key]" @click="ui.layers[c.key] = !ui.layers[c.key]; track('layer', { layer: c.key, on: ui.layers[c.key] })">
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
/* docked: lives in the timeline's header, only on phones */
.chips.docked { position: relative; top: auto; right: auto; display: none; }
@media (max-width: 760px) {
  .chips:not(.docked) { display: none; }
  .chips.docked { display: block; }
  .docked .fold { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; padding: 0; }
  .docked .list { display: none; position: absolute; top: 38px; right: 0; flex-direction: column; align-items: flex-end; z-index: 8; }
  .docked .chip { white-space: nowrap; } /* as wide as its label, on one line */
  .docked.open .list { display: flex; }
}
</style>
