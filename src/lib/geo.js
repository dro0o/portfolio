// Plain geometry helpers, free of MapLibre so they load anywhere (tests, scripts).
export const point = (center, properties = {}) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: center },
  properties,
})
export const collection = (features) => ({ type: 'FeatureCollection', features })

/** Great-ish distance in km (haversine) */
export function km([lng1, lat1], [lng2, lat2]) {
  const r = Math.PI / 180
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(a))
}

/** Point at fraction t (0..1) along a polyline, plus the line up to that point. */
export function along(coords, t) {
  if (coords.length < 2) return { at: coords[0], partial: coords.slice() }
  const seg = []
  let total = 0
  for (let i = 1; i < coords.length; i++) { const d = km(coords[i - 1], coords[i]); seg.push(d); total += d }
  let target = total * Math.min(Math.max(t, 0), 1)
  const partial = [coords[0]]
  for (let i = 0; i < seg.length; i++) {
    if (target <= seg[i] || i === seg.length - 1) {
      const f = seg[i] ? Math.min(target / seg[i], 1) : 1
      const [a, b] = [coords[i], coords[i + 1]]
      const at = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
      partial.push(at)
      return { at, partial, index: f >= 1 ? i + 1 : i }
    }
    target -= seg[i]
    partial.push(coords[i + 1])
  }
}
