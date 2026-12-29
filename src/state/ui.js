// One shared UI state for the single-page globe: the card tab, the selected item,
// the timeline window, the visible layers and playback. The URL mirrors tab + selection.
import { reactive } from 'vue'
import { track } from '../lib/analytics.js'

export const ui = reactive({
  tab: 'about', // about | projects | resume
  selected: null, // a project id or a career id
  range: null, // [from, to): decimal years on month starts (2016 + 2/12 = Mar 2016); [2015, 2016] is all of 2015. null = all years
  layers: { projects: true, career: true, journeys: true },
  playing: false,
  sheet: 'half', // phones: the bottom sheet's height, 'peek' (just its bar and tabs), 'half' or 'full'
  brushing: false, // the timeline window is being dragged (the map waits for the drop)
  trip: null, // id of the featured trip being replayed (content/about.yml trips)
  tripRun: 0, // bumps to replay the same trip
  tour: 0, // bumps to ease out to the tilted, turning globe (About tab)
  orbit: false, // a slow, steeply tilted circle around the middle of the view (timeline button)
})

export function select(id, tab) {
  ui.selected = ui.selected === id ? null : id
  if (tab) ui.tab = tab
  if (ui.selected) track('select', { id })
}

export function setRange(r) {
  ui.range = r
}

/** Replay a featured trip (or replay it again); the globe and timeline follow ui.trip */
export function playTrip(id) {
  ui.selected = null
  ui.playing = false
  ui.trip = id
  ui.tripRun++
  track('trip', { id })
}

/** The About tab's globe tour: back to how the page opens (no selection, trip or year range, every
 *  layer on), then the globe eases out, tilts a little and turns */
export function startTour() {
  ui.selected = null
  ui.playing = false
  ui.trip = null
  ui.range = null
  ui.orbit = false
  Object.assign(ui.layers, { projects: true, career: true, journeys: true })
  ui.tour++
  track('reset-view')
}
