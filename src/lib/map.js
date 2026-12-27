import * as maplibregl from 'maplibre-gl'
// MapLibre 6 looks for its worker (which decodes the map tiles) next to its own file, which doesn't exist
// once Vite has bundled it: without this, the globe draws but no tiles ever appear. `?url` makes Vite ship
// the worker as a file of its own and hands back its address.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
maplibregl.setWorkerUrl(workerUrl)
import content from '../content/index.js'

/** Map style from content/site.yml; VITE_MAP_STYLE in .env.local overrides it for dev. */
export const mapStyle = () => import.meta.env.VITE_MAP_STYLE || content.site.map.style

export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function webglSupported() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

export function createMap(container, options = {}) {
  return new maplibregl.Map({
    container,
    style: mapStyle(),
    attributionControl: { compact: true },
    ...options,
  })
}

export { point, collection, km, along } from './geo.js'

export { maplibregl }
