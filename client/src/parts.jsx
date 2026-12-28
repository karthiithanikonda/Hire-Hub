import { MapPin, X } from 'lucide-react'
import { lazy, Suspense, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { areas, nearestArea } from '../../shared/areas.js'
import { distanceKm } from '../../shared/geo.js'
import { allSkills, canonical } from '../../shared/skills.js'
import { ago, kmText, pay, typeName, useApp, walkinText } from './lib'

export const LazyMap = lazy(() => import('./Map'))
export const MapBox = (props) => (
  <Suspense fallback={<div className="map" />}>
    <LazyMap {...props} />
  </Suspense>
)

/** The distance on a road stone, as they stand next to Indian highways. */
export const Stone = ({ km, small }) => {
  const [n, unit] = kmText(km).split(' ')
  return (
    <span className={small ? 'stone small' : 'stone'}>
      <b>{n}</b>
      <span>{unit}</span>
    </span>
  )
}

export const Score = ({ match }) => (
  <span className={`score ${match.score >= 70 ? 'high' : match.score >= 45 ? 'mid' : ''}`}>
    <b>{match.score}%</b> match
  </span>
)

export const WalkinTag = ({ walkin }) => walkin && walkin.state !== 'over' && <span className={`tag ${walkin.state === 'now' ? 'now' : 'walk'}`}>{walkinText(walkin)}</span>

export function JobRow({ job, active, onHover, children }) {
  return (
    <li className={`job ${active ? 'active' : ''}`} onMouseEnter={onHover && (() => onHover(job.id))}>
      {job.km !== null && <Stone km={job.km} />}
      <div className="job-main">
        <h3><Link to={`/jobs/${job.id}`}>{job.title}</Link></h3>
        <p className="soft">{job.business}, {job.area}</p>
        <p className="job-pay"><b>{pay(job)}</b>, {typeName(job.type)}</p>
        <p className="tags">
          {!job.open && <span className="tag">Closed</span>}
          <WalkinTag walkin={job.walkin} />
          {job.found === 'meaning' && <span className="tag">Similar meaning</span>}
          {job.match?.matched.map((s) => <span key={s} className="tag have">{s}</span>)}
        </p>
        {children}
      </div>
      <div className="job-side">
        {job.match && <Score match={job.match} />}
        <span className="soft small">{ago(job.createdAt)}</span>
      </div>
    </li>
  )
}

export const Notice = ({ children, tone = '' }) => <p className={`notice ${tone}`} role={tone === 'bad' ? 'alert' : undefined}>{children}</p>
export const Empty = ({ title, children }) => <div className="empty"><h2>{title}</h2>{children}</div>

/** Shows an error or a waiting line, and the content once it is there. */
export function Loaded({ state, children }) {
  if (state.error) return <Notice tone="bad">{state.error.message}</Notice>
  if (!state.data) return <p className="soft pad" role="status">Loading…</p>
  return children(state.data)
}

export function Field({ label, hint, error, children }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <span className="soft small" id={`${id}-h`}>{hint}</span>}
      {children({ id, 'aria-describedby': error ? `${id}-e` : hint ? `${id}-h` : undefined, 'aria-invalid': error ? true : undefined })}
      {error && <span className="error" id={`${id}-e`}>{error}</span>}
    </div>
  )
}

export function Choices({ label, options, value, onChange }) {
  return (
    <fieldset className="choices">
      <legend>{label}</legend>
      {Object.entries(options).map(([key, name]) => (
        <label key={key} className="chip">
          <input type="checkbox" checked={value.includes(key)} onChange={(e) => onChange(e.target.checked ? [...value, key] : value.filter((v) => v !== key))} />
          <span>{name}</span>
        </label>
      ))}
    </fieldset>
  )
}

export function SkillsField({ label, hint, value, onChange, error }) {
  const [text, setText] = useState('')
  const listId = useId()
  const add = (raw) => {
    const name = canonical(raw)
    setText('')
    if (name && value.length < 12 && !value.some((v) => v.toLowerCase() === name.toLowerCase())) onChange([...value, name])
  }
  return (
    <Field label={label} hint={hint} error={error}>
      {(props) => (
        <>
          <span className="skills">
            {value.map((s) => (
              <span key={s} className="tag have">
                {s}
                <button type="button" aria-label={`Remove ${s}`} onClick={() => onChange(value.filter((v) => v !== s))}><X size={14} /></button>
              </span>
            ))}
          </span>
          <span className="inline">
            <input {...props} list={listId} value={text} maxLength={40} placeholder="Type a skill" onChange={(e) => (allSkills.includes(e.target.value) ? add(e.target.value) : setText(e.target.value))}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text) } }} onBlur={() => text.trim() && add(text)} />
            <datalist id={listId}>{allSkills.filter((s) => !value.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
            <button type="button" className="btn plain" onClick={() => add(text)}>Add</button>
          </span>
        </>
      )}
    </Field>
  )
}

/** Asks the browser for the position and names the closest known area. */
export function locate(onPlace, onError) {
  if (!navigator.geolocation) return onError('This browser cannot find your location. Choose an area instead.')
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => onPlace(named({ lat: coords.latitude, lng: coords.longitude })),
    () => onError('Your location is not available. Choose an area instead.'),
    { timeout: 10000 },
  )
}
export const named = (point) => {
  const near = nearestArea(point, distanceKm)
  return { lat: point.lat, lng: point.lng, area: near.km < 3 ? near.name : 'My location' }
}

export function PlaceSelect({ place, onChange, ...props }) {
  const { toast } = useApp()
  const known = areas.some((a) => a.name === place.area)
  return (
    <select {...props} value={place.area} onChange={(e) => {
      if (e.target.value === '#here') return locate(onChange, toast)
      const a = areas.find((x) => x.name === e.target.value)
      if (a) onChange({ area: a.name, lat: a.lat, lng: a.lng })
    }}>
      <option value="#here">Use my location</option>
      {!known && <option value={place.area}>{place.area}</option>}
      {areas.map((a) => <option key={a.name}>{a.name}</option>)}
    </select>
  )
}

export function PlaceField({ label, hint, place, onChange }) {
  return (
    <>
      <Field label={label} hint={hint}>{(props) => <PlaceSelect {...props} place={place} onChange={onChange} />}</Field>
      <MapBox center={place} pin={place} onPick={(p) => onChange(named(p))} />
      <p className="soft small"><MapPin size={14} /> Tap the map to set the exact spot.</p>
    </>
  )
}
