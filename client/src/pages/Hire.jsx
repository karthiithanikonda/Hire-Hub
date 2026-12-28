import { MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ago, api, dayName, pay, statusName, typeName, useApp, useLoad } from '../lib'
import { Empty, Loaded, Notice, Score, WalkinTag } from '../parts'
import { useForm } from './Account'
import { WalkinFields, emptyWalkin } from './PostJob'

const useLiveReload = (state) => {
  const { onLive } = useApp()
  const { reload } = state
  useEffect(() => onLive((event) => { if (event === 'notice' || event === 'again') reload() }), [onLive, reload])
}

export function Hire() {
  const { user } = useApp()
  const state = useLoad('/hire')
  useLiveReload(state)
  return (
    <div className="wrap">
      <div className="title-row"><h1>{user.business}</h1><Link className="btn" to="/hire/new">Post a job</Link></div>
      <Loaded state={state}>
        {(jobs) => jobs.length ? (
          <ul className="jobs mine-jobs">
            {jobs.map((j) => (
              <li key={j.id} className={`job ${j.open ? '' : 'closed'}`}>
                <Link className="people" to={`/hire/${j.id}`} aria-label={`${j.applicants} applicants for ${j.title}`}><b>{j.applicants}</b><span>{j.applicants === 1 ? 'person' : 'people'}</span></Link>
                <div className="job-main">
                  <h3><Link to={`/hire/${j.id}`}>{j.title}</Link></h3>
                  <p className="soft">{pay(j)}, {typeName(j.type)}, posted {ago(j.createdAt)}</p>
                  <p className="tags">
                    {!j.open && <span className="tag">Closed</span>}
                    {j.fresh > 0 && <span className="tag now">{j.fresh} new</span>}
                    {j.hired > 0 && <span className="tag have">{j.hired} of {j.openings} selected</span>}
                    <WalkinTag walkin={j.walkin} />
                    {j.walkin && j.walkin.state !== 'over' && <span className="tag">{j.walkin.taken} tokens taken</span>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : <Empty title="Post your first job"><p>People who live nearby will see it at once.</p><Link className="btn" to="/hire/new">Post a job</Link></Empty>}
      </Loaded>
    </div>
  )
}

export function HireJob() {
  const { id } = useParams()
  const state = useLoad(`/hire/${id}`)
  useLiveReload(state)
  return <div className="wrap"><Loaded state={state}>{(data) => <Applicants {...data} reload={state.reload} />}</Loaded></div>
}

function Applicants({ job, applicants, queue, reload }) {
  const { toast } = useApp()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const act = (work) => work().then(reload, (e) => toast(e.message))
  const chat = (seekerId) => act(async () => navigate(`/chat/${(await api('POST', '/chats', { jobId: job.id, seekerId })).id}`))
  const decide = (p, status) => act(() => api('PUT', `/hire/${job.id}/applicants/${p.id}`, { status }))
  return (
    <>
      <div className="title-row">
        <div><h1>{job.title}</h1><p className="soft">{pay(job)}, {typeName(job.type)}, {job.openings} {job.openings === 1 ? 'opening' : 'openings'}, <Link to={`/jobs/${job.id}`}>See it as a job seeker</Link></p></div>
        <button className="btn plain" onClick={() => act(() => api('PUT', `/jobs/${job.id}/open`, { open: !job.open }))}>{job.open ? 'Close this job' : 'Open again'}</button>
      </div>
      <div className="cols">
        <section>
          <h2>{applicants.length ? `${applicants.length} ${applicants.length === 1 ? 'person' : 'people'} applied, best match first` : 'Nobody applied yet'}</h2>
          <ul className="applicants">
            {applicants.map((p) => (
              <li key={p.id}>
                <div className="title-row"><h3>{p.name}</h3><Score match={p.match} /></div>
                <p className="soft">{p.km} km away, applied {ago(p.appliedAt)} <span className={`status ${p.status}`}>{statusName[p.status]}</span></p>
                {p.note && <blockquote>{p.note}</blockquote>}
                {p.about && <p>{p.about}</p>}
                <p className="tags">
                  {p.match.matched.map((s) => <span key={s} className="tag have">{s}</span>)}
                  {p.match.related.map((s) => <span key={s} className="tag near">{s}: knows something close</span>)}
                  {p.match.missing.map((s) => <span key={s} className="tag miss">{s}: missing</span>)}
                </p>
                <div className="buttons">
                  {p.status !== 'hired' && <button className="btn" onClick={() => decide(p, 'hired')}>Select</button>}
                  {p.status === 'applied' && <button className="btn plain" onClick={() => decide(p, 'shortlisted')}>Shortlist</button>}
                  {p.status !== 'rejected' ? <button className="btn plain" onClick={() => decide(p, 'rejected')}>Not this time</button> : <button className="btn plain" onClick={() => decide(p, 'applied')}>Look again</button>}
                  <button className="btn plain" onClick={() => chat(p.id)}><MessageCircle size={18} />Chat</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <aside className="actions">
          <div className="walkin-box">
            <h2>Walk-in queue</h2>
            {job.walkin && !editing && <><p><WalkinTag walkin={job.walkin} />{job.walkin.state === 'over' && `The interview of ${dayName(job.walkin.day)} is over.`}</p><p>{job.walkin.place}</p></>}
            {!editing && (queue.length
              ? <ol className="queue">{queue.map((p) => <li key={p.id}><b>{p.token}</b><span>{p.name}<span className="soft small"> {p.match.score}% match, {p.km} km</span></span><button className="icon" aria-label={`Chat with ${p.name}`} onClick={() => chat(p.id)}><MessageCircle size={18} /></button></li>)}</ol>
              : <p className="soft">{job.walkin ? 'No tokens taken yet.' : 'Meet people without appointments. They see your interview on the radar.'}</p>)}
            {editing
              ? <WalkinEditor job={job} close={() => setEditing(false)} reload={reload} />
              : <button className="btn plain wide" onClick={() => setEditing(true)}>{job.walkin ? 'Change the time' : 'Plan a walk-in'}</button>}
          </div>
        </aside>
      </div>
    </>
  )
}

function WalkinEditor({ job, close, reload }) {
  const w = job.walkin
  const f = useForm(w ? { day: w.day, starts: w.starts, ends: w.ends, place: w.place, seats: w.seats } : { ...emptyWalkin(), place: `${job.business}, ${job.area}` })
  return (
    <form onSubmit={f.send(async (v) => { await api('PUT', `/jobs/${job.id}/walkin`, v); close(); reload() })}>
      <WalkinFields value={f.values} onChange={f.setValues} />
      {f.error && <Notice tone="bad">{f.error.message}</Notice>}
      <div className="buttons"><button className="btn" disabled={f.busy}>Save</button><button type="button" className="btn plain" onClick={close}>Cancel</button></div>
    </form>
  )
}
