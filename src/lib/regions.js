// Project regions for the globe: a GeoJSON outline from content/regions, or a circle around location.
import content from '../content/index.js'

function circle([lon, lat], km, steps = 72) {
  const r = Math.PI / 180, d = km / 6371, la = lat * r, lo = lon * r, ring = []
  for (let i = 0; i <= steps; i++) {
    const b = (i / steps) * 2 * Math.PI
    const lat2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b))
    const lon2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(lat2))
    ring.push([lon2 / r, lat2 / r])
  }
  return { type: 'Polygon', coordinates: [ring] }
}

function bbox(geom) {
  const pts = (geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates).flatMap((p) => p[0])
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]
}

export const regionFeatures = content.projects
  .filter((p) => p.location && p.region)
  .map((p) => {
    const geometry = p.region.geojson ? content.regions[p.region.geojson].geometry : circle(p.location.center, p.region.radius_km)
    const box = bbox(geometry)
    const area = (box[1][0] - box[0][0]) * (box[1][1] - box[0][1]) * Math.cos(((box[0][1] + box[1][1]) / 2) * (Math.PI / 180))
    return { type: 'Feature', id: p.id, geometry, properties: { id: p.id, title: p.title, label: p.location.label, area }, bbox: box }
  })
  // largest first, so smaller regions (Croo Mobile inside the US) draw on top and win hover and clicks
  .sort((a, b) => b.properties.area - a.properties.area)

export const regionById = Object.fromEntries(regionFeatures.map((f) => [f.id, f]))
