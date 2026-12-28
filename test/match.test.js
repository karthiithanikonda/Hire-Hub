import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bearing, box, distanceKm } from '../shared/geo.js'
import { adviseSkills, buildIdf, matchJob, scoreDistance, scoreSkills, weights, wordFit } from '../shared/match.js'
import { monthlyPay, parseQuery } from '../shared/query.js'
import { canonical, findSkills, tidySkills } from '../shared/skills.js'

const guntur = { lat: 16.3067, lng: 80.4365 }
const vijayawada = { lat: 16.5062, lng: 80.648 }

test('distance and direction', () => {
  assert.equal(distanceKm(guntur, guntur), 0)
  assert.ok(Math.abs(distanceKm(guntur, vijayawada) - 31.7) < 0.5)
  assert.ok(Math.abs(bearing(guntur, { lat: 17, lng: guntur.lng })) < 0.01)
  assert.ok(Math.abs(bearing(guntur, { lat: guntur.lat, lng: 81 }) - 90) < 0.5)
})

test('the search square contains the whole circle', () => {
  for (const lat of [0, 16.3, 60]) {
    const b = box({ lat, lng: 80 }, 5)
    for (const edge of [{ lat: b.north, lng: 80 }, { lat: b.south, lng: 80 }, { lat, lng: b.east }, { lat, lng: b.west }]) assert.ok(distanceKm({ lat, lng: 80 }, edge) >= 5)
  }
})

test('different spellings are one skill', () => {
  assert.equal(canonical('ReactJS'), 'React')
  assert.equal(canonical('Beekeeping'), 'Beekeeping')
  assert.deepEqual(tidySkills(['react', 'React.js', 'Excel']), ['React', 'MS Excel'])
  assert.deepEqual(findSkills('Need a cashier who knows Excel and react.js.').sort(), ['Billing', 'MS Excel', 'React'])
  assert.deepEqual(findSkills('A reactive person'), [])
})

test('skills: same, related and missing', () => {
  const r = scoreSkills(['reactjs', 'cashier'], ['React', 'Node.js', 'Cooking'])
  assert.deepEqual([r.matched, r.related, r.missing], [['React'], ['Node.js'], ['Cooking']])
  assert.ok(Math.abs(r.score - 1.4 / 3) < 1e-9)
  assert.equal(scoreSkills([], []).score, 1)
})

test('distance points only fall when the job is farther away', () => {
  assert.equal(scoreDistance(0.5, 5), 1)
  assert.equal(scoreDistance(5, 5), 0.5)
  assert.equal(scoreDistance(10, 5), 0)
  let last = 1
  for (let km = 0; km < 15; km += 0.25) {
    const s = scoreDistance(km, 5)
    assert.ok(s <= last && s >= 0)
    last = s
  }
})

test('the parts explain the total', () => {
  assert.equal(Object.values(weights).reduce((a, b) => a + b), 1)
  const jobs = [
    { title: 'React intern', category: 'Software', type: 'intern', description: 'Build screens in React', skills: ['React'], km: 1 },
    { title: 'Cook', category: 'Food', type: 'full', description: 'Prepare breakfast', skills: ['Cooking'], km: 4 },
  ]
  const idf = buildIdf(jobs)
  const person = { skills: ['React'], about: 'I build screens in React', types: ['intern'], radius: 5 }
  const [good, bad] = jobs.map((j) => matchJob(person, j, wordFit(person, j, idf)))
  assert.ok(good.score > 90 && bad.score < 30, `${good.score} ${bad.score}`)
  for (const m of [good, bad]) assert.ok(Math.abs(Object.values(m.parts).reduce((s, p) => s + p.points, 0) - m.score) <= 2)
})

test('advice names the skill that lifts the most scores', () => {
  const person = { skills: ['React'], types: [], radius: 5 }
  const job = (id, skills) => {
    const j = { id, title: `Job ${id}`, type: 'full', skills, km: 1, textFit: 0.5 }
    return { ...j, match: matchJob(person, j, 0.5) }
  }
  const [first, ...rest] = adviseSkills(person, [job(1, ['React', 'SQL']), job(2, ['React', 'SQL']), job(3, ['React', 'Teaching'])])
  assert.equal(first.skill, 'SQL')
  assert.deepEqual(first.jobs.map((j) => j.id), [1, 2])
  assert.ok(first.jobs.every((j) => j.after > j.before))
  assert.deepEqual(rest.map((r) => r.skill), ['Teaching'])
  assert.deepEqual(adviseSkills(person, [job(1, ['React'])]), [])
})

test('sentences become filters', () => {
  assert.deepEqual(parseQuery('part time shop job within 2 km, walk-in tomorrow'), { types: ['part'], radius: 2, minPay: null, walkin: 'tomorrow', text: 'shop' })
  assert.deepEqual(parseQuery('Full-time cook above ₹15,000 per month'), { types: ['full'], radius: null, minPay: 15000, walkin: null, text: 'cook' })
  assert.deepEqual(parseQuery('internship in react at least 10k'), { types: ['intern'], radius: null, minPay: 10000, walkin: null, text: 'react' })
  assert.deepEqual(parseQuery('walking distance'), { types: [], radius: 1.5, minPay: null, walkin: null, text: '' })
  assert.deepEqual(parseQuery('walk in interviews today').walkin, 'today')
  assert.equal(parseQuery('').text, '')
})

test('pay is compared per month', () => {
  assert.equal(monthlyPay(500, 'day'), 13000)
  assert.equal(monthlyPay(12000, 'month'), 12000)
})
