import L from 'leaflet'
import { useEffect, useRef } from 'react'

const icon = (text, kind) => L.divIcon({ className: `pin ${kind}`, html: `<span>${text}</span>`, iconSize: [48, 34], iconAnchor: [24, 40] })

/** Street map. Shows either jobs with their distance, or one pin that can be moved. */
export default function Map({ center, radius, jobs, active, onSelect, pin, onPick }) {
  const box = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const calls = useRef({})
  useEffect(() => { Object.assign(calls.current, { onSelect, onPick }) })

  useEffect(() => {
    const m = L.map(box.current, { zoomControl: false, zoomSnap: 0.25 }).setView([16.3035, 80.4378], 14)
    L.control.zoom({ position: 'bottomright' }).addTo(m)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(m)
    m.on('click', (e) => calls.current.onPick?.({ lat: e.latlng.lat, lng: e.latlng.wrap().lng }))
    map.current = m
    layer.current = L.layerGroup().addTo(m)
    let hidden = !box.current.clientWidth
    const watch = new ResizeObserver(() => {
      m.invalidateSize()
      // On phones the map starts hidden. It can only find the right zoom once it has a size.
      if (hidden && box.current?.clientWidth) { hidden = false; calls.current.fit?.() }
    })
    watch.observe(box.current)
    return () => { watch.disconnect(); m.remove() }
  }, [])

  const { lat, lng } = center
  useEffect(() => {
    const fit = () => {
      if (radius) map.current.fitBounds(L.latLng(lat, lng).toBounds(radius * 2000), { animate: false })
      else map.current.setView([lat, lng], Math.max(map.current.getZoom(), 14), { animate: false })
    }
    calls.current.fit = fit
    fit()
  }, [lat, lng, radius])

  useEffect(() => {
    const g = layer.current
    g.clearLayers()
    if (pin) L.marker([pin.lat, pin.lng], { icon: icon('Here', 'mine'), keyboard: false }).addTo(g)
    if (!jobs) return
    L.circle([lat, lng], { radius: radius * 1000, color: '#232227', weight: 2, dashArray: '4 8', fillColor: '#ffd52e', fillOpacity: 0.12, interactive: false }).addTo(g)
    L.circleMarker([lat, lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#232227', fillOpacity: 1, interactive: false }).addTo(g)
    // Jobs within about 300 metres of each other share one pin.
    const spots = Object.groupBy(jobs, (j) => `${Math.round(j.lat / 0.003)},${Math.round(j.lng / 0.003)}`)
    for (const list of Object.values(spots)) {
      const [first] = list
      const on = list.some((j) => j.id === active)
      const label = list.length > 1 ? `${list.length} jobs` : `${first.km} km`
      L.marker([first.lat, first.lng], { icon: icon(label, on ? 'on' : ''), title: list.map((j) => j.title).join(', '), zIndexOffset: on ? 1000 : 0 })
        .on('click', () => calls.current.onSelect?.(first.id)).addTo(g)
    }
  }, [jobs, active, lat, lng, radius, pin])

  return <div className="map" ref={box} role="region" aria-label="Map" />
}
