import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { VoiceButton } from '../ai'
import { api, pay, useApp, useLoad, walkinText } from '../lib'
import { PlaceSelect, Stone, WalkinTag } from '../parts'
import { RadarDial } from './Radar'

export const demo = { seeker: 'seeker@demo.hirehub.local', employer: 'shop@demo.hirehub.local', password: 'hirehub-demo' }

export function DemoButtons() {
  const { enter, toast } = useApp()
  const [busy, setBusy] = useState(false)
  const open = async (email) => {
    setBusy(true)
    try {
      enter(await api('POST', '/login', { email, password: demo.password }))
    } catch (e) {
      toast(e.status === 401 ? 'The demo accounts are not on this server.' : e.message)
      setBusy(false)
    }
  }
  return (
    <div className="demo">
      <button className="btn" disabled={busy} onClick={() => open(demo.seeker)}>Try it as a job seeker</button>
      <button className="btn plain" disabled={busy} onClick={() => open(demo.employer)}>Try it as a shop owner</button>
    </div>
  )
}

/** One job per employer, so the road does not show the same shop twice. */
const roadside = (jobs) => jobs.filter((j, i) => jobs.findIndex((x) => x.employerId === j.employerId) === i).slice(0, 4)

export function Home() {
  const { place, setPlace } = useApp()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const near = useLoad(`/jobs?lat=${place.lat}&lng=${place.lng}&radius=5`)
  const jobs = near.data?.jobs ?? []
  const walkins = jobs.filter((j) => j.walkin && j.walkin.state !== 'over')

  return (
    <div className="home">
      <section className="hero">
        <div className="wrap">
          <h1>Find jobs right around you</h1>
          <p className="lead">Shops, clinics, startups and delivery teams near your home are hiring. See how far each job is, how well it fits you and where you can walk in today.</p>
          <form className="find" onSubmit={(e) => { e.preventDefault(); navigate(`/jobs?q=${encodeURIComponent(text)}`) }}>
            <label><span>What work?</span><input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="make coffee for guests, within 2 km" /></label>
            <label><span>Near</span><PlaceSelect place={place} onChange={setPlace} /></label>
            <VoiceButton onText={(spoken, done) => { setText(spoken); if (done) navigate(`/jobs?q=${encodeURIComponent(spoken.trim())}`) }} />
            <button className="btn dark">Find jobs</button>
          </form>
        </div>
        <div className="road">
          <ul className="wrap milestones">
            {roadside(jobs).map((j) => (
              <li key={j.id}>
                <Link to={`/jobs/${j.id}`} className="milestone">
                  <Stone km={j.km} />
                  <strong>{j.title}</strong>
                  <span>{j.business}</span>
                  <span>{pay(j)}</span>
                  <WalkinTag walkin={j.walkin} />
                </Link>
              </li>
            ))}
            {near.data && !jobs.length && <li className="none">No jobs within 5 km of this place yet. Choose an area of Guntur to see the demo.</li>}
          </ul>
        </div>
      </section>

      <section className="wrap split">
        <div>
          <h2>AI that understands what you mean</h2>
          <p>A language model reads the meaning of your words, so “repair smartphones” finds a job called Mobile Repair Trainee. It runs on this server and sends nothing to another company.</p>
          <p>Every match score shows where its points come from and which skill is still missing.</p>
          <DemoButtons />
        </div>
        <Breakdown match={{ score: 90, parts: { skills: { points: 32, of: 40 }, distance: { points: 18, of: 20 }, type: { points: 15, of: 15 }, text: { points: 25, of: 25 } }, matched: ['JavaScript', 'React'], related: ['Git'], missing: [] }} example />
      </section>

      <section className="night">
        <div className="wrap split">
          <div>
            <h2>Skip the waiting. Walk in.</h2>
            <p>The radar shows who is holding interviews near you, today and in the next days. Take a token with one tap, so you know your place in the queue before you leave home.</p>
            <ul className="walk-list">
              {walkins.slice(0, 3).map((j) => <li key={j.id}><Link to={`/jobs/${j.id}`}>{j.title}</Link><span>{walkinText(j.walkin)}, {j.km} km away</span></li>)}
            </ul>
            <Link className="btn" to="/radar">Open the radar</Link>
          </div>
          <RadarDial jobs={walkins} radius={5} />
        </div>
      </section>

      <section className="wrap split hire-band">
        <div>
          <h2>Hiring for your shop or office?</h2>
          <p>Post a job in about a minute. People who live nearby see it first, and you get applicants sorted by fit, an interview queue and a chat.</p>
          <Link className="btn dark" to="/signup?role=employer">Post your first job</Link>
        </div>
        <ul className="plain-list">
          <li><b>Free for workers.</b> Jobs that ask for a registration fee or deposit are refused.</li>
          <li><b>Your address stays private.</b> Employers see how far away you live, not where.</li>
          <li><b>No long forms.</b> Your skills and your area are enough to start.</li>
        </ul>
      </section>
      <footer><div className="wrap"><p><b>Hire-Hub</b>, from an idea by team Code Foreg. The businesses, people and jobs in this demo are invented.</p></div></footer>
    </div>
  )
}

const partNames = { skills: 'Skills', distance: 'Distance', type: 'Type of work', text: 'Your own words' }
export function Breakdown({ match, example }) {
  return (
    <div className="breakdown">
      <p className="big"><b>{match.score}%</b> match{example && <span className="soft small"> (example: Software Intern, 2 km away)</span>}</p>
      <dl>
        {Object.entries(partNames).map(([key, name]) => {
          const { points, of } = match.parts[key]
          return (
            <div key={key}>
              <dt>{name}</dt>
              <dd><span className="bar" style={{ '--w': of / 40 }}><i style={{ width: `${(points / of) * 100}%` }} /></span>{points} of {of}</dd>
            </div>
          )
        })}
      </dl>
      <p className="tags">
        {match.matched.map((s) => <span key={s} className="tag have">{s}</span>)}
        {match.related.map((s) => <span key={s} className="tag near">{s}: you know something close</span>)}
        {match.missing.map((s) => <span key={s} className="tag miss">{s}: missing</span>)}
      </p>
    </div>
  )
}
