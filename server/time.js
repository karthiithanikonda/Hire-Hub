// Interviews happen on Indian time, wherever the server runs.
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function indiaNow(date = new Date()) {
  const p = Object.fromEntries(parts.formatToParts(date).map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}

export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

/** "over", "now", "today" or "later" */
export function walkinState(walkin, now = indiaNow()) {
  if (walkin.day < now.day || (walkin.day === now.day && walkin.ends <= now.time)) return 'over'
  if (walkin.day > now.day) return 'later'
  return walkin.starts <= now.time ? 'now' : 'today'
}
