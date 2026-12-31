<script setup>
// The floating card: About, Projects and Resume. On phones it becomes a bottom sheet.
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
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

// Phones: the sheet rests at one of three heights. 'peek' shows only its bar, tabs and credit, leaving the globe
// and timeline free; 'half' shares the screen; 'full' is for reading. Swipe the bar up or down to move one
// height (the sheet follows your finger, then snaps); a tap, or Enter on the keyboard, goes to half from
// peek or full, and to full from half.
const SHEETS = ['peek', 'half', 'full']
const HEIGHT = { peek: 'var(--peek)', half: '38dvh', full: '82dvh' } // as in the styles below
const gripLabel = { peek: 'Show the card', half: 'Expand the card', full: 'Lower the card' }
const dragY = ref(0)
let grab = null
function step(by) { ui.sheet = SHEETS[Math.max(0, Math.min(2, SHEETS.indexOf(ui.sheet) + by))] }
function tap() { ui.sheet = ui.sheet === 'half' ? 'full' : 'half' }
function gripDown(e) { grab = { y: e.clientY }; dragY.value = 0; e.currentTarget.setPointerCapture?.(e.pointerId) }
function gripMove(e) { if (grab) dragY.value = e.clientY - grab.y }
function gripUp() {
  if (!grab) return
  const dy = dragY.value
  grab = null; dragY.value = 0
  if (Math.abs(dy) < 8) tap()
  else if (dy < -40) step(1)
  else if (dy > 40) step(-1)
}
function gripKey(e) { if (e.detail === 0) tap() } // keyboard 'click' only; pointers use gripUp

// peek is exactly the bar, the tabs and the map credit (which must stay visible), measured rather than
// guessed so it holds with any font or text size. It's part of the card's style binding: Vue rewrites the
// style attribute when a drag ends, and a value set on the element by hand would be wiped with it (the
// sheet then lost its peek height and jumped open on the next drag).
const card = ref(null)
const peek = ref(0)
let sizes
function measurePeek() {
  const h = ['.grip', '.top', '.credit'].reduce((sum, s) => sum + (card.value?.querySelector(s)?.offsetHeight ?? 0), 2) // + borders
  if (h > 2) peek.value = h
}
const sheetStyle = computed(() => ({
  ...(peek.value ? { '--peek': `${peek.value}px` } : {}),
  ...(dragY.value ? { height: `calc(${HEIGHT[ui.sheet]} - ${dragY.value}px)` } : {}),
}))
onMounted(() => {
  measurePeek()
  sizes = new ResizeObserver(measurePeek)
  for (const s of ['.grip', '.top', '.credit']) { const n = card.value?.querySelector(s); if (n) sizes.observe(n) }
})
onBeforeUnmount(() => sizes?.disconnect())

// Choosing something (on the globe, the timeline or in the card) brings a lowered or full sheet to half,
// so both the choice in the card and the globe are in view. The panels scroll to the choice themselves;
// once the sheet has finished growing, it's scrolled into view again, since it may have been hidden.
watch(() => ui.selected, (id) => { if (id && ui.sheet !== 'half') ui.sheet = 'half' })
function settled(e) {
  if (e.target !== e.currentTarget || e.propertyName !== 'height' || !(ui.selected || ui.trip)) return
  const el = ['p', 'r'].map((k) => document.getElementById(`${k}-${ui.selected}`)).find(Boolean) ?? document.getElementById(`t-${ui.trip}`)
  el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
</script>

<template>
  <aside ref="card" class="card" :class="[`sheet-${ui.sheet}`, { dragging: dragY !== 0 }]" aria-label="About, projects and resume"
    :style="sheetStyle" @transitionend="settled">
    <button class="grip" :aria-label="gripLabel[ui.sheet]" :aria-expanded="ui.sheet !== 'peek'"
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
.top { flex: none; display: flex; align-items: center; gap: 10px; padding: 12px 14px 10px; border-bottom: 1px solid rgba(255,255,255,.1); }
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
  .card.sheet-full { height: 82vh; height: 82dvh; }
  /* peek: the bar, the tabs and the map credit, with the panel folded away (--peek is measured in the script) */
  .card.sheet-peek { height: var(--peek, 104px); }
  /* the bar, tabs and credit never give up height (flex: none); the panel between them folds to nothing,
     its padding included, so it can't squeeze the bar out of sight */
  .card.sheet-peek .scroll { padding-top: 0; padding-bottom: 0; }
  .card.dragging { transition: none; max-height: 92vh; max-height: 92dvh; min-height: var(--peek, 104px); }
  .grip { flex: none; display: block; width: 100%; padding: 10px 0 6px; touch-action: none; cursor: grab; }
  .grip span { display: block; width: 40px; height: 4px; border-radius: 2px; background: rgba(255,255,255,.35); margin: 0 auto; }
  .top { padding-top: 6px; }
  .logo { height: 24px; }
  .tab { padding: 6px 9px; }
}
</style>
