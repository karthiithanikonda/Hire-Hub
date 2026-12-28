import { List, Map as MapIcon, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { types } from '../../../shared/query.js'
import { VoiceButton } from '../ai'
import { typeName, useApp, useLoad } from '../lib'
import { Choices, Empty, JobRow, Loaded, MapBox, PlaceSelect } from '../parts'

const inr = new Intl.NumberFormat('en-IN')
const walkinNames = { any: 'walk-in interview', today: 'walk-in today', tomorrow: 'walk-in tomorrow' }

export function Jobs() {
  const { user, place, setPlace } = useApp()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [text, setText] = useState(q)
  const [active, setActive] = useState(null)
  const [more, setMore] = useState(false) // phones: filters are hidden until asked for
  const [asMap, setAsMap] = useState(false) // phones: list or map
  useEffect(() => setText(q), [q])

  const chosen = (params.get('types') ?? '').split(',').filter(Boolean)
  const radius = Number(params.get('radius')) || user?.radius || 5
  const sort = params.get('sort') ?? (q ? 'fit' : user?.role === 'seeker' ? 'match' : 'near')
  const walkin = params.get('walkin') ?? ''
  const narrowed = chosen.length + Number(Boolean(walkin)) + Number(params.has('radius'))
  const change = (values) => setParams((old) => {
    const next = new URLSearchParams(old)
    for (const [k, v] of Object.entries(values)) v ? next.set(k, v) : next.delete(k)
    return next
  }, { replace: true })

  const query = new URLSearchParams({ lat: place.lat, lng: place.lng, radius, sort, q, types: chosen.join(',') })
  if (walkin) query.set('walkin', walkin)
  const state = useLoad(`/jobs?${query}`)

  return (
    <div className={`finder ${asMap ? 'as-map' : ''}`}>
      <div className="results">
        <h1>Jobs near {place.area}</h1>
        <form className="search" onSubmit={(e) => { e.preventDefault(); change({ q: text.trim() }) }}>
          <label className="grow"><span className="sr">Search</span><input type="search" value={text} maxLength={200} onChange={(e) => { setText(e.target.value); if (!e.target.value) change({ q: '' }) }} placeholder="Try: part-time work within 2 km, walk-in today" /></label>
          <VoiceButton onText={(spoken, done) => { setText(spoken); if (done) change({ q: spoken.trim() }) }} />
          <button className="btn" aria-label="Search"><Search size={20} /></button>
        </form>
        <div className="phone-row">
          <button className="btn plain" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal size={18} />Filters{narrowed > 0 && <b className="count">{narrowed}</b>}</button>
          <button className="btn plain" onClick={() => setAsMap(!asMap)}>{asMap ? <List size={18} /> : <MapIcon size={18} />}{asMap ? 'List' : 'Map'}</button>
        </div>
        <div className={`more ${more ? 'open' : ''}`}>
        <div className="filters">
          <label>Near <PlaceSelect place={place} onChange={setPlace} /></label>
          <label>Within <select value={radius} onChange={(e) => change({ radius: e.target.value })}>{[...new Set([1, 2, 3, 5, 10, 20, radius])].sort((a, b) => a - b).map((r) => <option key={r} value={r}>{r} km</option>)}</select></label>
          <label>Sort by <select value={sort} onChange={(e) => change({ sort: e.target.value })}>
            {user?.role === 'seeker' && <option value="match">Best match</option>}
            {q && <option value="fit">What you searched</option>}
            <option value="near">Closest</option><option value="pay">Highest pay</option><option value="new">Newest</option>
          </select></label>
          <label>Interview <select value={walkin} onChange={(e) => change({ walkin: e.target.value })}><option value="">Any</option><option value="any">Walk-in</option><option value="today">Walk-in today</option><option value="tomorrow">Walk-in tomorrow</option></select></label>
        </div>
        <Choices label="Type of work" options={types} value={chosen} onChange={(v) => change({ types: v.join(',') })} />
        </div>

        <Loaded state={state}>
          {({ jobs, total, used }) => {
            const understood = [used.text && `“${used.text}”`, ...used.types.map(typeName), `within ${used.radius} km`, used.minPay > 0 && `₹${inr.format(used.minPay)} a month or more`, used.walkin && walkinNames[used.walkin]].filter(Boolean)
            return (
              <>
                <p className="found" role="status"><b>{total} {total === 1 ? 'job' : 'jobs'}</b>{q ? `, searched for: ${understood.join(', ')}` : ` within ${used.radius} km`}</p>
                {!user && total > 0 && <p className="soft small"><Link to="/signup">Join free</Link> to see how well each job fits you.</p>}
                {jobs.length
                  ? <ul className="jobs">{jobs.map((j) => <JobRow key={j.id} job={j} active={j.id === active} onHover={setActive} />)}</ul>
                  : <Empty title="Nothing here yet">
                      <p>Try a longer distance or fewer filters.</p>
                      <button className="btn" onClick={() => { setText(''); setParams({ radius: '10' }) }}>Show all jobs within 10 km</button>
                    </Empty>}
              </>
            )
          }}
        </Loaded>
      </div>
      <div className="side-map">
        <MapBox center={place} radius={state.data?.used.radius ?? radius} jobs={state.data?.jobs ?? []} active={active} onSelect={(id) => {
          setActive(id)
          document.querySelector(`a[href="/jobs/${id}"]`)?.scrollIntoView({ block: 'center' })
        }} />
      </div>
    </div>
  )
}
