import { Bookmark, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ago, api, pay, statusName, typeName, useApp, useLoad, walkinText } from '../lib'
import { Empty, JobRow, Loaded, MapBox, Notice, Stone, WalkinTag } from '../parts'
import { Breakdown } from './Home'

export function Job() {
  const { id } = useParams()
  const { place } = useApp()
  const state = useLoad(`/jobs/${id}?lat=${place.lat}&lng=${place.lng}`)
  if (state.error?.status === 404) return <Empty title={state.error.message}><Link className="btn" to="/jobs">See other jobs</Link></Empty>
  return <Loaded state={state}>{(job) => <JobView key={job.id} job={job} reload={state.reload} />}</Loaded>
}

function JobView({ job, reload }) {
  const { user, place, toast } = useApp()
  const navigate = useNavigate()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const act = async (work, done) => {
    if (!user) return navigate('/login', { state: { from: `/jobs/${job.id}` } })
    setBusy(true)
    try {
      const result = await work()
      if (done) toast(typeof done === 'function' ? done(result) : done)
      reload()
    } catch (e) {
      toast(e.message)
    }
    setBusy(false)
  }
  const chat = () => act(async () => navigate(`/chat/${(await api('POST', '/chats', { jobId: job.id })).id}`))
  const seeker = user?.role !== 'employer'
  const w = job.walkin

  return (
    <div className="wrap job-page">
      <div className="job-head">
        <Stone km={job.km} />
        <div>
          <h1>{job.title}</h1>
          <p>{job.business}, {job.area}. Posted {ago(job.createdAt)}.</p>
        </div>
      </div>
      <div className="cols">
        <div>
          <dl className="facts">
            <div><dt>Pay</dt><dd>{pay(job)}</dd></div>
            <div><dt>Type</dt><dd>{typeName(job.type)}</dd></div>
            <div><dt>Openings</dt><dd>{job.openings}</dd></div>
          </dl>
          <p className="desc">{job.description}</p>
          {job.skills.length > 0 && <><h2>Skills asked for</h2><p className="tags">{job.skills.map((s) => <span key={s} className="tag">{s}</span>)}</p></>}
          {job.match && <><h2>Why this score</h2><Breakdown match={job.match} /></>}
          <h2>Where it is</h2>
          <MapBox center={place} radius={Math.max(1, job.km * 1.2)} jobs={[job]} active={job.id} />
          <p className="soft small">The distance is a straight line from {place.area}. The road can be longer. <a href={`https://www.openstreetmap.org/directions?from=${place.lat}%2C${place.lng}&to=${job.lat}%2C${job.lng}`} target="_blank" rel="noreferrer">Show the way</a></p>
          <Similar job={job} place={place} />
        </div>
        <aside className="actions">
          {!job.open && <Notice>This job is closed.</Notice>}
          {job.mine && <Link className="btn wide" to={`/hire/${job.id}`}>See applicants</Link>}
          {seeker && job.open && (
            <>
              {job.application
                ? <Notice tone="good"><b>{statusName[job.application.status]}.</b> You applied {ago(job.application.createdAt)}.</Notice>
                : <>
                    {user && <label className="stack">Short note, if you like<textarea rows="2" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="When can you start?" /></label>}
                    <button className="btn wide" disabled={busy} onClick={() => act(() => api('POST', `/jobs/${job.id}/apply`, { note }), `${job.business} has your application.`)}>Apply now</button>
                  </>}
              <button className="btn plain wide" disabled={busy} onClick={chat}><MessageCircle size={18} />Ask a question</button>
              <button className="btn plain wide" disabled={busy} aria-pressed={Boolean(job.saved)} onClick={() => act(() => api('PUT', `/jobs/${job.id}/saved`, { saved: !job.saved }))}><Bookmark size={18} fill={job.saved ? 'currentColor' : 'none'} />{job.saved ? 'Saved' : 'Save for later'}</button>
            </>
          )}
          {w && w.state !== 'over' && (
            <div className="walkin-box">
              <h2>Walk-in interview</h2>
              <p><WalkinTag walkin={w} /></p>
              <p>{w.place}</p>
              {job.token
                ? <>
                    <p className="token"><span>Your token</span><b>{job.token}</b></p>
                    <button className="link" disabled={busy} onClick={() => act(() => api('DELETE', `/jobs/${job.id}/token`), 'Your token is free for someone else.')}>I cannot come</button>
                  </>
                : seeker && job.open && (w.taken < w.seats
                  ? <><button className="btn dark wide" disabled={busy} onClick={() => act(() => api('POST', `/jobs/${job.id}/token`), (r) => `Your token is number ${r.number}.`)}>Take a token</button><p className="soft small">{w.seats - w.taken} of {w.seats} left</p></>
                  : <p>All tokens are taken.</p>)}
              <p className="soft small">{walkinText(w).startsWith('Walk in now') ? 'You can go there now.' : 'Bring an ID and your phone.'}</p>
            </div>
          )}
          <p className="soft small">Never pay money to get a job. Real employers do not ask for it.</p>
        </aside>
      </div>
    </div>
  )
}

/** Jobs about the same kind of work, found by meaning. */
function Similar({ job, place }) {
  const { data } = useLoad(`/jobs/${job.id}/similar?lat=${place.lat}&lng=${place.lng}`)
  if (!data?.length) return null
  return <><h2>Similar jobs</h2><ul className="jobs">{data.map((j) => <JobRow key={j.id} job={j} />)}</ul></>
}
