import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { types } from '../../shared/query.js'

export async function api(method, path, body) {
  let res
  try {
    res = await fetch(`/api${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) })
  } catch {
    throw new Error('Hire-Hub cannot be reached. Is the server running?')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong'), { status: res.status, fields: data.fields ?? {} })
  return data
}

/** Loads a path of the API and loads it again when the path changes. Late answers are ignored. */
export function useLoad(path) {
  const [state, setState] = useState({ path: null, data: null, error: null })
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!path) return
    let current = true
    api('GET', path).then(
      (data) => current && setState({ path, data, error: null }),
      (error) => current && setState({ path, data: null, error }),
    )
    return () => { current = false }
  }, [path, round])
  const reload = useCallback(() => setRound((n) => n + 1), [])
  return { data: state.data, error: state.path === path ? state.error : null, loading: state.path !== path, reload }
}

export const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)

const inr = new Intl.NumberFormat('en-IN')
export const typeName = (t) => types[t] ?? t
export const pay = (j) => `₹${j.payMin === j.payMax ? inr.format(j.payMin) : `${inr.format(j.payMin)} to ${inr.format(j.payMax)}`} a ${j.payPer}`
export const kmText = (km) => (km < 1 ? `${Math.max(100, Math.round(km * 10) * 100)} m` : `${km} km`)

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const dayNumber = (day) => Date.parse(`${day}T00:00:00Z`) / 86400000
export function dayName(day) {
  const diff = dayNumber(day) - dayNumber(today())
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
}
export const clock = (t) => {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}
export function walkinText(w) {
  if (w.state === 'over') return 'Walk-in is over'
  if (w.state === 'now') return `Walk in now, until ${clock(w.ends)}`
  const day = dayName(w.day)
  return `Walk in ${/^To/.test(day) ? day.toLowerCase() : day}, ${clock(w.starts)} to ${clock(w.ends)}`
}

export function ago(iso) {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`
  const days = Math.round(minutes / 1440)
  return days === 1 ? 'yesterday' : `${days} days ago`
}
export const statusName = { applied: 'Applied', shortlisted: 'Shortlisted', hired: 'Selected', rejected: 'Not selected' }
