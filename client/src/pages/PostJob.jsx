import { useNavigate } from 'react-router-dom'
import { types } from '../../../shared/query.js'
import { findSkills } from '../../../shared/skills.js'
import { api, today, useApp } from '../lib'
import { Field, Notice, PlaceField, SkillsField } from '../parts'
import { useForm } from './Account'

const categories = ['Shop', 'Delivery', 'Food', 'Office', 'Software', 'Design', 'Teaching', 'Health', 'Repairs', 'Other']

export const emptyWalkin = () => {
  const next = new Date(Date.parse(`${today()}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)
  return { day: next, starts: '10:00', ends: '13:00', place: '', seats: 20 }
}

export function WalkinFields({ value, onChange }) {
  const set = (name, number) => (e) => onChange({ ...value, [name]: number ? Number(e.target.value) : e.target.value })
  return (
    <>
      <Field label="Day">{(p) => <input {...p} type="date" required min={today()} value={value.day} onChange={set('day')} />}</Field>
      <div className="pair">
        <Field label="From">{(p) => <input {...p} type="time" required value={value.starts} onChange={set('starts')} />}</Field>
        <Field label="Until">{(p) => <input {...p} type="time" required value={value.ends} onChange={set('ends')} />}</Field>
      </div>
      <Field label="Address">{(p) => <input {...p} required minLength={3} maxLength={160} value={value.place} onChange={set('place')} placeholder="Shop name, street" />}</Field>
      <Field label="People you can meet">{(p) => <input {...p} type="number" required min="1" max="200" value={value.seats || ''} onChange={set('seats', true)} />}</Field>
    </>
  )
}

export function PostJob() {
  const { user, toast } = useApp()
  const navigate = useNavigate()
  const f = useForm({ title: '', category: 'Shop', type: 'full', description: '', skills: [], payMin: '', payMax: '', payPer: 'month', openings: 1, walkin: null, area: user.area, lat: user.lat, lng: user.lng })
  const { values, set, setValues, fields } = f
  const number = (name) => (e) => set(name)(e.target.value === '' ? '' : Number(e.target.value))
  const found = findSkills(`${values.title} ${values.description}`).filter((s) => !values.skills.includes(s))
  return (
    <div className="wrap narrow">
      <h1>Post a job</h1>
      <form onSubmit={f.send(async (v) => { const { id } = await api('POST', '/jobs', v); toast('Your job is live.'); navigate(`/hire/${id}`) })}>
        <Field label="Job title" error={fields.title}>{(p) => <input {...p} required minLength={3} maxLength={80} value={values.title} onChange={set('title')} placeholder="Shop assistant" />}</Field>
        <div className="pair">
          <Field label="Area of work">{(p) => <select {...p} value={values.category} onChange={set('category')}>{categories.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
          <Field label="Type">{(p) => <select {...p} value={values.type} onChange={set('type')}>{Object.entries(types).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}</Field>
        </div>
        <Field label="What will the person do?" hint="Tasks, hours and days off" error={fields.description}>{(p) => <textarea {...p} rows="4" required minLength={20} maxLength={2000} value={values.description} onChange={set('description')} />}</Field>
        {found.length > 0 && <p className="found-skills">From your text: {found.map((s) => <button type="button" key={s} className="chip-btn" onClick={() => setValues((v) => ({ ...v, skills: [...v.skills, s].slice(0, 12) }))}>Add {s}</button>)}</p>}
        <SkillsField label="Skills needed" hint="Leave this empty if anyone can start" value={values.skills} onChange={set('skills')} error={fields.skills} />
        <div className="pair three">
          <Field label="Pay from (₹)" error={fields.payMin}>{(p) => <input {...p} type="number" required min="1" max="1000000" value={values.payMin} onChange={number('payMin')} />}</Field>
          <Field label="to (₹)" error={fields.payMax}>{(p) => <input {...p} type="number" required min={values.payMin || 1} max="1000000" value={values.payMax} onChange={number('payMax')} />}</Field>
          <Field label="per">{(p) => <select {...p} value={values.payPer} onChange={set('payPer')}><option>month</option><option>day</option><option>hour</option></select>}</Field>
        </div>
        <Field label="Openings">{(p) => <input {...p} type="number" required min="1" max="500" value={values.openings} onChange={number('openings')} />}</Field>
        <PlaceField label="Place of work" place={{ area: values.area, lat: values.lat, lng: values.lng }} onChange={(p) => setValues((v) => ({ ...v, ...p }))} />
        <label className="check"><input type="checkbox" checked={Boolean(values.walkin)} onChange={(e) => set('walkin')(e.target.checked ? { ...emptyWalkin(), place: `${user.business}, ${values.area}` } : null)} /> Hold a walk-in interview</label>
        {values.walkin && <div className="walkin-box"><WalkinFields value={values.walkin} onChange={set('walkin')} /></div>}
        {f.error && <Notice tone="bad">{f.error.message}</Notice>}
        <button className="btn wide" disabled={f.busy}>Post the job</button>
      </form>
    </div>
  )
}
