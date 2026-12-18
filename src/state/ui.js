// One shared UI state for the single-page globe: the card tab, the selected item,
// the timeline window, the visible layers and playback. The URL mirrors tab + selection.
import { reactive } from 'vue'

export const ui = reactive({
  tab: 'about', // about | projects | resume
  selected: null, // a project id or a career id
  range: null, // [firstYear, lastYear] inclusive, or null for all years
  layers: { projects: true, career: true, journeys: true },
  playing: false,
  sheetOpen: false, // phones: bottom sheet expanded
  brushing: false, // the timeline window is being dragged (the map waits for the drop)
})

export function select(id, tab) {
  ui.selected = ui.selected === id ? null : id
  if (tab) ui.tab = tab
}

export function setRange(r) {
  ui.range = r
}
