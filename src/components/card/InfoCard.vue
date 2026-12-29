<script setup>
// The floating card: About, Projects and Resume. On phones it becomes a bottom sheet.
import { ref, watch } from 'vue'
import content from '../../content/index.js'
import { ui } from '../../state/ui.js'
import AboutPanel from './AboutPanel.vue'
import ProjectsPanel from './ProjectsPanel.vue'
import ResumePanel from './ResumePanel.vue'

const { site } = content
const tabs = [
  { key: 'about', label: 'About', icon: 'mdi-fingerprint' },
  { key: 'projects', label: 'Projects', icon: 'mdi-fire' },
  { key: 'resume', label: 'Resume', icon: 'mdi-cellphone-cog' },
]
const scroller = ref(null)
watch(() => ui.tab, () => { if (scroller.value) scroller.value.scrollTop = 0 })
// on phones the sheet keeps its height: only the bar opens or closes it
// About is the home page: choosing it clears the selection, so the URL goes back to the bare site
function pick(key) {
  ui.tab = key
  if (key === 'about') ui.selected = null
}

// Phones: the bar at the top of the sheet. Swipe it up to open the sheet, down to close it (it follows your
// finger, then snaps); a tap, or Enter on the keyboard, toggles.
const dragY = ref(0)
let grab = null
function gripDown(e) { grab = { y: e.clientY }; dragY.value = 0; e.currentTarget.setPointerCapture?.(e.pointerId) }
function gripMove(e) { if (grab) dragY.value = e.clientY - grab.y }
function gripUp() {
  if (!grab) return
  const dy = dragY.value
  grab = null; dragY.value = 0
  if (Math.abs(dy) < 8) ui.sheetOpen = !ui.sheetOpen
  else if (dy < -40) ui.sheetOpen = true
  else if (dy > 40) ui.sheetOpen = false
}
function gripKey(e) { if (e.detail === 0) ui.sheetOpen = !ui.sheetOpen } // keyboard 'click' only; pointers use gripUp
</script>

<template>
  <aside class="card" :class="{ open: ui.sheetOpen, dragging: dragY !== 0 }" aria-label="About, projects and resume"
    :style="dragY ? { height: `calc(${ui.sheetOpen ? 82 : 38}dvh - ${dragY}px)` } : null">
    <button class="grip" :aria-label="ui.sheetOpen ? 'Collapse' : 'Expand'" :aria-expanded="ui.sheetOpen"
      @pointerdown="gripDown" @pointermove="gripMove" @pointerup="gripUp" @pointercancel="gripUp" @click="gripKey"><span /></button>
    <header class="top">
      <img v-if="site.logo" :src="site.logo" alt="" class="logo" />
      <nav class="tabs" role="tablist">
        <button v-for="t in tabs" :key="t.key" role="tab" :aria-selected="ui.tab === t.key" class="tab" :class="{ on: ui.tab === t.key }" @click="pick(t.key)">
          <v-icon :icon="t.icon" size="16" /> {{ t.label }}
        </button>
      </nav>
    </header>
    <div ref="scroller" class="scroll" role="tabpanel">
      <AboutPanel v-if="ui.tab === 'about'" />
      <ProjectsPanel v-else-if="ui.tab === 'projects'" />
      <ResumePanel v-else />
    </div>
    <footer v-if="site.map?.attribution_note" class="credit">
      <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ·
      <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> ·
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>
    </footer>
  </aside>
</template>

<style scoped>
.card { position: fixed; z-index: 7; top: 16px; left: 16px; bottom: 16px; width: 420px; display: flex; flex-direction: column;
  background: rgba(10, 14, 24, .8); border: 1px solid rgba(255,255,255,.12); border-radius: 16px; backdrop-filter: blur(10px);
  box-shadow: 0 10px 40px rgba(0,0,0,.45); color: #fff; overflow: hidden; }
.top { display: flex; align-items: center; gap: 10px; padding: 12px 14px 10px; border-bottom: 1px solid rgba(255,255,255,.1); }
.logo { height: 30px; }
.tabs { display: flex; gap: 4px; margin-left: auto; }
.tab { display: inline-flex; align-items: center; gap: 5px; padding: 6px 11px; border-radius: 16px; font-size: 13px; color: rgba(255,255,255,.75); }
.tab:hover { color: #fff; background: rgba(255,255,255,.07); }
.tab.on { background: var(--brand-gradient); color: var(--on-brand); font-weight: 500; }
.scroll { flex: 1; overflow-y: auto; padding: 14px 16px 18px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.25) transparent; }
.grip { display: none; }
.credit { flex: none; padding: 6px 16px 8px; font-size: 10.5px; color: rgba(255,255,255,.45); border-top: 1px solid rgba(255,255,255,.08); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.credit a { color: inherit; text-decoration: none; }
.credit a:hover { color: #fff; text-decoration: underline; }
@media (max-width: 760px) {
  /* Heights in dvh: the part of the screen the browser actually leaves the page, which changes with its
     toolbars. Plain vh assumes the toolbars are hidden, so in browsers with tall bars (Brave on iPhone) an
     open sheet ran off the top of the screen, taking the bar to close it with it. vh is the fallback for
     browsers without dvh. */
  .card { top: auto; left: 0; right: 0; bottom: 0; width: auto; height: 38vh; height: 38dvh; border-radius: 16px 16px 0 0; transition: height .3s ease; }
  .card.open { height: 82vh; height: 82dvh; }
  .card.dragging { transition: none; max-height: 92vh; max-height: 92dvh; min-height: 20vh; min-height: 20dvh; }
  .grip { display: block; width: 100%; padding: 10px 0 6px; touch-action: none; cursor: grab; }
  .grip span { display: block; width: 40px; height: 4px; border-radius: 2px; background: rgba(255,255,255,.35); margin: 0 auto; }
  .top { padding-top: 6px; }
  .logo { height: 24px; }
  .tab { padding: 6px 9px; }
}
</style>
