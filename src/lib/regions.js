// Project regions for the globe: a GeoJSON outline from content/regions, or a circle around location.
import content from '../content/index.js'

export function circle([lon, lat], km, steps = 72) {
  const r = Math.PI / 180, d = km / 6371, la = lat * r, lo = lon * r, ring = []
  for (let i = 0; i <= steps; i++) {
    const b = (i / steps) * 2 * Math.PI
    const lat2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b))
    const lon2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(lat2))
    ring.push([lon2 / r, lat2 / r])
  }
  return { type: 'Polygon', coordinates: [ring] }
}

const ringArea = (r) => Math.abs(r.reduce((s, p, i) => (i ? s + (r[i - 1][0] * p[1] - p[0] * r[i - 1][1]) : 0), 0)) / 2

// Bounds used for framing: only the main landmass(es). Outlying islands (Cabo Verde for Africa)
// stay in the outline but would otherwise drag the camera out over open ocean.
function bbox(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates
  const areas = polys.map((p) => ringArea(p[0]))
  const big = Math.max(...areas)
  const pts = polys.filter((_, i) => areas[i] >= big * 0.05).flatMap((p) => p[0])
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]
}

/** "San Jose, CA", or "Global · prototyped with San Jose" for global projects */
export const placeLabel = (p) => (p.scope === 'global' ? `Global · ${p.location?.label ?? ''}`.replace(/ · $/, '') : p.location?.label ?? '')

export const regionFeatures = content.projects
  .filter((p) => p.location && p.region)
  .map((p) => {
    const geometry = p.region.geojson ? content.regions[p.region.geojson].geometry : circle(p.location.center, p.region.radius_km)
    const box = bbox(geometry)
    const area = (box[1][0] - box[0][0]) * (box[1][1] - box[0][1]) * Math.cos(((box[0][1] + box[1][1]) / 2) * (Math.PI / 180))
    return { type: 'Feature', id: p.id, geometry, properties: { id: p.id, title: p.title, label: placeLabel(p), area, global: p.scope === 'global' }, bbox: box }
  })
  // largest first, so smaller regions (Croo Mobile inside the US) draw on top and win hover and clicks
  .sort((a, b) => b.properties.area - a.properties.area)

export const regionById = Object.fromEntries(regionFeatures.map((f) => [f.id, f]))

export const projectById = Object.fromEntries(content.projects.map((p) => [p.id, p]))

// Pins for global projects anchored to an area too small to see from orbit (Zürich's city limits);
// they fade out as you zoom in
export const smallRegionPins = {
  type: 'FeatureCollection',
  features: regionFeatures.filter((f) => f.properties.global && f.properties.area < 2).map((f) => ({
    type: 'Feature', geometry: { type: 'Point', coordinates: projectById[f.id].location.center }, properties: f.properties,
  })),
}
