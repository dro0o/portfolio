import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { ui } from '../../src/state/ui.js'

export const vuetify = createVuetify()
export const mountWithApp = (component, options = {}) =>
  mount(component, { ...options, global: { plugins: [vuetify], ...(options.global ?? {}) } })

export function resetUi() {
  Object.assign(ui, { tab: 'about', selected: null, range: null, playing: false, sheetOpen: false, brushing: false, trip: null, orbit: false })
  Object.assign(ui.layers, { projects: true, career: true, journeys: true })
}
