// The match score: a content-based recommender that can explain itself.
// Four parts are scored from 0 to 1 and joined with fixed weights.
import { canonical, groupOf } from './skills.js'

export const weights = { skills: 0.45, distance: 0.25, type: 0.15, text: 0.15 }

const stop = new Set('a an and are as at be by for from has have i in is it my of on or our the this to we will with you your work job looking need needed'.split(' '))
const words = (text) => (text.toLowerCase().match(/[a-z][a-z0-9+#.]*[a-z0-9+#]/g) ?? []).filter((w) => !stop.has(w))

const jobText = (job) => [job.title, job.title, job.category, job.description, ...job.skills].join(' ')
const personText = (p) => [p.about ?? '', ...p.skills].join(' ')

/** How rare each word is over all jobs. "Tally" says more about a job than "good". */
export function buildIdf(jobs) {
  const df = new Map()
  for (const job of jobs) for (const w of new Set(words(jobText(job)))) df.set(w, (df.get(w) ?? 0) + 1)
  return { size: jobs.length, df }
}

function vector(text, idf) {
  const v = new Map()
  for (const w of words(text)) v.set(w, (v.get(w) ?? 0) + 1)
  for (const [w, tf] of v) v.set(w, (1 + Math.log(tf)) * Math.log((1 + idf.size) / (1 + (idf.df.get(w) ?? 0)) + 1))
  return v
}

function cosine(a, b) {
  let dot = 0
  for (const [w, x] of a) dot += x * (b.get(w) ?? 0)
  const len = (v) => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0))
  return dot ? dot / (len(a) * len(b)) : 0
}

/** Full points for the same skill, 40% for a related one, nothing otherwise. */
export function scoreSkills(mine, wanted) {
  const have = new Set(mine.map((s) => canonical(s).toLowerCase()))
  const haveGroups = new Set(mine.map(groupOf).filter(Boolean))
  const matched = []
  const related = []
  const missing = []
  for (const skill of wanted) {
    if (have.has(canonical(skill).toLowerCase())) matched.push(skill)
    else if (haveGroups.has(groupOf(skill))) related.push(skill)
    else missing.push(skill)
  }
  const score = wanted.length ? (matched.length + 0.4 * related.length) / wanted.length : 1
  return { score, matched, related, missing }
}

/** 1 within walking distance, 0.5 at the edge of the person's range, 0 at twice the range. */
export function scoreDistance(km, range) {
  if (km <= 1) return 1
  if (km <= range) return 1 - 0.5 * ((km - 1) / Math.max(0.1, range - 1))
  return Math.max(0, 0.5 * (2 - km / range))
}

/** person: { skills, about, types, radius }. job needs "km", the distance to the person. */
export function matchJob(person, job, idf) {
  const skills = scoreSkills(person.skills, job.skills)
  const parts = {
    skills: skills.score,
    distance: scoreDistance(job.km, person.radius),
    type: person.types.length === 0 || person.types.includes(job.type) ? 1 : 0,
    // Short texts rarely share many words, so 0.5 already counts as a full match.
    text: Math.min(1, cosine(vector(personText(person), idf), vector(jobText(job), idf)) * 2),
  }
  const total = Object.entries(weights).reduce((sum, [k, w]) => sum + w * parts[k], 0)
  return {
    score: Math.round(total * 100),
    parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, { points: Math.round(v * weights[k] * 100), of: Math.round(weights[k] * 100) }])),
    matched: skills.matched,
    related: skills.related,
    missing: skills.missing,
  }
}
