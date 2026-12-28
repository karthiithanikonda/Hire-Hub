import { useState } from 'react'
import { Link } from 'react-router-dom'
import { clock, dayName, pay, useApp, useLoad } from '../lib'
import { Empty, Loaded, PlaceSelect, Score } from '../parts'

const size = 300 // half of the drawing

/** Real distance and direction. Jobs at the same address stand next to each other. */
function positions(jobs, radius) {
  const used = []
  return jobs.map((j) => {
    const r = Math.min(1, j.km / radius) * 270
    const a = (j.bearing * Math.PI) / 180
    let x = size + r * Math.sin(a)
    let y = size - r * Math.cos(a)
    while (used.some((u) => Math.hypot(u.x - x, u.y - y) < 36)) { x += 26; y += 26 }
    used.push({ x, y })
    return { job: j, x, y }
  })
}

export function RadarDial({ jobs, radius, active, onActive }) {
  const rings = [1 / 3, 2 / 3, 1]
  return (
    <div className="dial">
      <div className="sweep" aria-hidden="true" />
      <svg viewBox="0 0 600 600" role="group" aria-label={`Radar with ${jobs.length} walk-in interviews within ${radius} km`}>
        {rings.map((r) => (
          <g key={r}>
            <circle cx={size} cy={size} r={r * 270} className="ring" />
            <text x={size} y={size - r * 270 + 20} textAnchor="middle">{Math.round(r * radius * 10) / 10} km</text>
          </g>
        ))}
        <path d="M300 30V570M30 300H570" className="ring thin" />
        <text x={size} y="22" textAnchor="middle">North</text>
        <circle cx={size} cy={size} r="9" className="you" />
        {positions(jobs, radius).map(({ job, x, y }, i) => (
          <Link key={job.id} to={`/jobs/${job.id}`} aria-label={`${job.title}, ${job.km} km`} onMouseEnter={() => onActive?.(job.id)} onFocus={() => onActive?.(job.id)}>
            <circle cx={x} cy={y} r="17" className={`dot ${job.walkin.state === 'now' ? 'now' : ''} ${job.id === active ? 'on' : ''}`} />
            <text x={x} y={y + 6.5} textAnchor="middle" className="dot-n">{i + 1}</text>
          </Link>
        ))}
      </svg>
    </div>
  )
}

export function Radar() {
  const { place, setPlace, user } = useApp()
  const [radius, setRadius] = useState(user?.radius ?? 5)
  const [when, setWhen] = useState('any')
  const [active, setActive] = useState(null)
  const state = useLoad(`/jobs?${new URLSearchParams({ lat: place.lat, lng: place.lng, radius, walkin: when })}`)
  return (
    <div className="night radar-page">
      <div className="wrap split">
        <div className="radar-side">
          <h1>Walk-in radar</h1>
          <div className="filters">
            <label>Around <PlaceSelect place={place} onChange={setPlace} /></label>
            <label>When <select value={when} onChange={(e) => setWhen(e.target.value)}><option value="any">Any day</option><option value="today">Today</option><option value="tomorrow">Tomorrow</option></select></label>
            <label className="range">Within {radius} km<input type="range" min="1" max="15" value={radius} onChange={(e) => setRadius(Number(e.target.value))} /></label>
          </div>
          <RadarDial jobs={state.data?.jobs ?? []} radius={radius} active={active} onActive={setActive} />
        </div>
        <Loaded state={state}>
          {({ jobs }) => jobs.length ? (
            <ol className="radar-list">
              {jobs.map((j) => (
                <li key={j.id} className={j.id === active ? 'on' : ''} onMouseEnter={() => setActive(j.id)}>
                  <h2><Link to={`/jobs/${j.id}`}>{j.title}</Link></h2>
                  <p>{j.business}, {j.km} km. {pay(j)}</p>
                  <p><span className={`tag ${j.walkin.state === 'now' ? 'now' : 'walk'}`}>{j.walkin.state === 'now' ? `Open now, until ${clock(j.walkin.ends)}` : `${dayName(j.walkin.day)}, ${clock(j.walkin.starts)} to ${clock(j.walkin.ends)}`}</span> {j.walkin.seats - j.walkin.taken} of {j.walkin.seats} tokens left {j.match && <Score match={j.match} />}</p>
                </li>
              ))}
            </ol>
          ) : <Empty title="No walk-ins here"><p>Try another day or a longer distance.</p></Empty>}
        </Loaded>
      </div>
    </div>
  )
}
