// First, before any component's styles: Vuetify 4 puts its CSS in cascade layers, and the order the layers
// are first seen sets which wins. This declares them in Vuetify's intended order (its reset lowest).
import 'vuetify/styles/layers'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router.js'
import vuetify from './plugins/vuetify.js'
import content from './content/index.js'
import { startAnalytics, trackingChoice, showNote } from './lib/analytics.js'
import 'maplibre-gl/dist/maplibre-gl.css'
import './styles/main.css'

// Theme values come from content/site.yml
const { site } = content
if (site) {
  const fonts = [site.theme.font_display, `${site.theme.font_body}:wght@400;500;700`]
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?${fonts.map((f) => 'family=' + f.replace(/ /g, '+')).join('&')}&display=swap`
  document.head.appendChild(link)
  const root = document.documentElement.style
  root.setProperty('--brand-1', site.theme.primary)
  root.setProperty('--brand-2', site.theme.secondary)
  root.setProperty('--font-display', `"${site.theme.font_display}", serif`)
  root.setProperty('--font-body', `"${site.theme.font_body}", sans-serif`)
  document.title = site.title
  const desc = document.createElement('meta')
  desc.name = 'description'
  desc.content = site.description ?? ''
  document.head.appendChild(desc)
}

const note = trackingChoice() // ?notrack / ?track, handled before the router reads the address
createApp(App).use(router).use(vuetify).mount('#app')
startAnalytics()
if (note) showNote(note)
