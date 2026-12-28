const rad = (deg) => (deg * Math.PI) / 180

/** Distance between two points on the earth in kilometres (haversine formula). */
export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Direction from a to b in degrees. 0 is north, 90 is east. */
export function bearing(a, b) {
  const dLng = rad(b.lng - a.lng)
  const y = Math.sin(dLng) * Math.cos(rad(b.lat))
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLng)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/** A square around a point. The database uses it to skip far jobs before the exact distance is worked out. */
export function box({ lat, lng }, km) {
  const dLat = km / 111.1
  const dLng = km / (111.1 * Math.max(0.05, Math.cos(rad(lat))))
  return { south: lat - dLat, north: lat + dLat, west: lng - dLng, east: lng + dLng }
}
