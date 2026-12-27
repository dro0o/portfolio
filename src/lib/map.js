import * as maplibregl from 'maplibre-gl'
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
