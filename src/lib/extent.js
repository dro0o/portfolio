// Bounds of a set of [lon, lat] points on the globe, taking the shortest way around in longitude,
// so a trip from California to Japan spans the Pacific instead of the whole world.

const wrap = (lon) => (lon >= -180 && lon < 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180)

/** → { west, east, south, north } with east possibly > 180 when the bounds cross the antimeridian */
export function lonLatExtent(points) {
  if (!points.length) return null
  const lats = points.map((p) => p[1])
  const lons = [...new Set(points.map((p) => wrap(p[0])))].sort((a, b) => a - b)
  // the widest empty gap between consecutive longitudes (wrapping around) is what the bounds leave out
  let gap = lons[0] + 360 - lons.at(-1), west = lons[0], east = lons.at(-1)
  for (let i = 1; i < lons.length; i++) {
    const g = lons[i] - lons[i - 1]
    if (g > gap) { gap = g; west = lons[i]; east = lons[i - 1] + 360 }
  }
  return { west, east, south: Math.min(...lats), north: Math.max(...lats) }
}

export const extentCenter = (e) => [wrap((e.west + e.east) / 2), (e.south + e.north) / 2]

/**
 * Zoom that fits the extent into a box of width × height pixels (Web Mercator scale; on the globe this is
 * close at the zooms where it matters). Never below minZoom (the whole globe) or above maxZoom.
 */
export function zoomForExtent(e, width, height, { minZoom = 0, maxZoom = 8 } = {}) {
  width = Math.max(1, width); height = Math.max(1, height) // never NaN, however little room is left
  const lonSpan = Math.max(e.east - e.west, 0.05)
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360))
  const latSpan = Math.max(merc(e.north) - merc(e.south), 0.001) // in radians of Mercator y
  const zx = Math.log2((width * 360) / (512 * lonSpan))
  const zy = Math.log2((height * 2 * Math.PI) / (512 * latSpan))
  return Math.max(minZoom, Math.min(maxZoom, zx, zy))
}
