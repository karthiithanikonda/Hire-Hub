import { useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { types } from '../../../shared/query.js'
import { SkillReader } from '../ai'
import { api, useApp, useLoad } from '../lib'
import { Choices, Field, Notice, PlaceField, SkillsField } from '../parts'
import { DemoButtons } from './Home'

function useForm(first) {
  const [values, setValues] = useState(first)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (name) => (v) => setValues((old) => ({ ...old, [name]: v?.target ? v.target.value : v }))
  const send = (work) => async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await work(values)
    } catch (err) {
      setError(err)
    }
    setBusy(false)
  }
  return { values, setValues, set, send, error, busy, fields: error?.fields ?? {} }
}
export { useForm }

const placeOf = ({ area, lat, lng }) => ({ area, lat, lng })

export function Login() {
  const { user, enter } = useApp()
  const { state } = useLocation()
  const f = useForm({ email: '', password: '' })
  if (user) return <Navigate to={state?.from ?? '/'} replace />
  return (
    <div className="wrap narrow">
      <h1>Sign in</h1>
      <form onSubmit={f.send(async (v) => { enter(await api('POST', '/login', v)) })}>
        <Field label="Email">{(p) => <input {...p} type="email" autoComplete="email" required value={f.values.email} onChange={f.set('email')} />}</Field>
        <Field label="Password">{(p) => <input {...p} type="password" autoComplete="current-password" required value={f.values.password} onChange={f.set('password')} />}</Field>
        {f.error && <Notice tone="bad">{f.error.message}</Notice>}
        <button className="btn wide" disabled={f.busy}>Sign in</button>
      </form>
      <p>New here? <Link to="/signup" state={state}>Join free</Link></p>
      <h2>Just looking?</h2>
      <DemoButtons />
    </div>
  )
}

function SeekerFields({ f }) {
  const { values, set, setValues, fields } = f
  return (
    <>
      <Field label="About you" hint="One or two sentences. What have you done, and what are you looking for?" error={fields.about}>{(p) => <textarea {...p} rows="3" maxLength={600} value={values.about} onChange={set('about')} />}</Field>
      <SkillReader resume text={values.about} skills={values.skills} onAdd={(s) => setValues((v) => ({ ...v, skills: [...v.skills, s].slice(0, 12) }))} />
      <SkillsField label="Your skills" value={values.skills} onChange={set('skills')} error={fields.skills} />
      <Choices label="Work you want (none means all)" options={types} value={values.types} onChange={set('types')} />
      <Field label={`How far will you go? ${values.radius} km`}>{(p) => <input {...p} type="range" min="1" max="20" value={values.radius} onChange={(e) => set('radius')(Number(e.target.value))} />}</Field>
    </>
  )
}

export function Signup() {
  const { user, enter, place } = useApp()
  const { state } = useLocation()
  const [params] = useSearchParams()
  const f = useForm({ role: params.get('role') === 'employer' ? 'employer' : 'seeker', name: '', business: '', email: '', password: '', about: '', skills: [], types: [], radius: 5, ...place })
  const { values, set, fields } = f
  const hiring = values.role === 'employer'
  if (user) return <Navigate to={state?.from ?? (hiring ? '/hire/new' : '/jobs')} replace />
  return (
    <div className="wrap narrow">
      <h1>Join Hire-Hub</h1>
      <form onSubmit={f.send(async (v) => { enter(await api('POST', '/signup', v)) })}>
        <fieldset className="roles">
          <legend>What brings you here?</legend>
          {[['seeker', 'I want work'], ['employer', 'I want to hire']].map(([role, name]) => (
            <label key={role}><input type="radio" name="role" checked={values.role === role} onChange={() => set('role')(role)} /><span>{name}</span></label>
          ))}
        </fieldset>
        <Field label="Your name" error={fields.name}>{(p) => <input {...p} autoComplete="name" required minLength={2} maxLength={60} value={values.name} onChange={set('name')} />}</Field>
        {hiring && <Field label="Shop or company" error={fields.business}>{(p) => <input {...p} autoComplete="organization" required minLength={2} maxLength={80} value={values.business} onChange={set('business')} />}</Field>}
        <Field label="Email" error={fields.email}>{(p) => <input {...p} type="email" autoComplete="email" required value={values.email} onChange={set('email')} />}</Field>
        <Field label="Password" hint="At least 8 characters" error={fields.password}>{(p) => <input {...p} type="password" autoComplete="new-password" required minLength={8} maxLength={100} value={values.password} onChange={set('password')} />}</Field>
        {!hiring && <SeekerFields f={f} />}
        <PlaceField label={hiring ? 'Where is your business?' : 'Where do you live?'} hint={hiring ? undefined : 'Employers only see the distance.'} place={placeOf(values)} onChange={(p) => f.setValues((v) => ({ ...v, ...p }))} />
        {f.error && <Notice tone="bad">{f.error.message}</Notice>}
        <button className="btn wide" disabled={f.busy}>{hiring ? 'Join and post a job' : 'Join and see my matches'}</button>
      </form>
      <p>Already here? <Link to="/login" state={state}>Sign in</Link></p>
    </div>
  )
}

export function Profile() {
  const { user, enter, toast } = useApp()
  const f = useForm({ name: user.name, business: user.business, about: user.about, skills: user.skills, types: user.types, radius: user.radius, ...placeOf(user) })
  const { values, set, fields } = f
  return (
    <div className="wrap narrow">
      <h1>Your profile</h1>
      {user.role === 'seeker' && <Advice key={JSON.stringify([user.skills, user.radius, user.lat, user.about, user.types])} />}
      <form onSubmit={f.send(async (v) => { enter(await api('PUT', '/me', v)); toast('Your profile is saved.') })}>
        <Field label="Your name" error={fields.name}>{(p) => <input {...p} required minLength={2} maxLength={60} value={values.name} onChange={set('name')} />}</Field>
        {user.role === 'employer'
          ? <Field label="Shop or company" error={fields.business}>{(p) => <input {...p} required minLength={2} maxLength={80} value={values.business} onChange={set('business')} />}</Field>
          : <SeekerFields f={f} />}
        <PlaceField label={user.role === 'employer' ? 'Where is your business?' : 'Where do you live?'} place={placeOf(values)} onChange={(p) => f.setValues((v) => ({ ...v, ...p }))} />
        {f.error && <Notice tone="bad">{f.error.message}</Notice>}
        <button className="btn wide" disabled={f.busy}>Save</button>
      </form>
      {!user.demo && <Safety />}
    </div>
  )
}

/** Which new skill would lift the most match scores nearby? */
function Advice() {
  const { data } = useLoad('/advice')
  if (!data?.length) return null
  return (
    <section className="walkin-box">
      <h2>What to learn next</h2>
      <p>These skills would lift your match score the most, for jobs near you that already fit a little.</p>
      <ul className="advice">
        {data.map((a) => (
          <li key={a.skill}>
            <b>{a.skill}</b>
            {a.jobs.slice(0, 2).map((j) => <span key={j.id}><Link to={`/jobs/${j.id}`}>{j.title}</Link> {j.before}% to {j.after}%</span>)}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Safety() {
  const { toast } = useApp()
  const f = useForm({ old: '', password: '' })
  const g = useForm({ password: '' })
  return (
    <>
      <h2 className="apart">Change your password</h2>
      <form onSubmit={f.send(async (v) => { await api('PUT', '/me/password', v); f.setValues({ old: '', password: '' }); toast('Your password is changed. Other devices are signed out.') })}>
        <Field label="Old password">{(p) => <input {...p} type="password" autoComplete="current-password" required value={f.values.old} onChange={f.set('old')} />}</Field>
        <Field label="New password" hint="At least 8 characters">{(p) => <input {...p} type="password" autoComplete="new-password" required minLength={8} maxLength={100} value={f.values.password} onChange={f.set('password')} />}</Field>
        {f.error && <Notice tone="bad">{f.error.message}</Notice>}
        <button className="btn plain" disabled={f.busy}>Change password</button>
      </form>
      <details className="apart">
        <summary>Delete my account</summary>
        <form onSubmit={g.send(async (v) => { await api('DELETE', '/me', v); window.location.assign('/') })}>
          <p>This removes your profile, applications, jobs and chats. It cannot be undone.</p>
          <Field label="Your password">{(p) => <input {...p} type="password" autoComplete="current-password" required value={g.values.password} onChange={g.set('password')} />}</Field>
          {g.error && <Notice tone="bad">{g.error.message}</Notice>}
          <button className="btn danger" disabled={g.busy}>Delete everything</button>
        </form>
      </details>
    </>
  )
}
