import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { io as connect } from 'socket.io-client'
import { refreshDemoDates } from '../server/demo.js'
import { addDays, indiaNow, walkinState } from '../server/time.js'
import { startServer } from './helpers.js'

let s
before(async () => (s = await startServer()))
after(() => s.close())

const here = 'lat=16.3035&lng=80.4378'
const newJob = (more = {}) => ({
  title: 'Tailor', category: 'Repairs', type: 'full', description: 'Stitch blouses and school uniforms in our shop.', skills: ['stitching'],
  payMin: 12000, payMax: 15000, payPer: 'month', openings: 1, area: 'Brodipet', lat: 16.304, lng: 80.438, ...more,
})
const tomorrow = () => addDays(indiaNow().day, 1)
const newUser = (n, more = {}) => ({ role: 'seeker', name: `Person ${n}`, email: `p${n}@example.com`, password: 'long-enough', area: 'Brodipet', lat: 16.3035, lng: 80.4378, ...more })

test('visitors see jobs, closest first', async () => {
  const { body } = await s.client().get(`/api/jobs?${here}&radius=3`)
  assert.ok(body.total > 10)
  const km = body.jobs.map((j) => j.km)
  assert.deepEqual(km, km.toSorted((a, b) => a - b))
  assert.ok(km.at(-1) <= 3)
  assert.equal(body.jobs[0].match, undefined)
  assert.equal((await s.client().get('/api/jobs')).status, 400)
})

test('the three jobs of the slides are 1, 2 and 3 km away', async () => {
  const { body } = await s.client().get(`/api/jobs?${here}&radius=5`)
  const km = (title) => body.jobs.find((j) => j.title === title).km
  assert.deepEqual([km('Shop Assistant'), km('Software Intern'), km('Delivery Partner')], [1, 2, 3])
})

test('filters and sentences', async () => {
  const c = s.client()
  const titles = async (q) => (await c.get(`/api/jobs?${here}&radius=5&${q}`)).body.jobs
  assert.ok((await titles('types=intern')).every((j) => j.type === 'intern'))
  assert.ok((await titles('minPay=20000')).every((j) => j.payMax * { month: 1, day: 26, hour: 208 }[j.payPer] >= 20000))
  assert.deepEqual((await titles(`q=${encodeURIComponent('react internship within 3 km')}`)).map((j) => j.title), ['Software Intern'])
  const walkins = await titles('walkin=tomorrow')
  assert.ok(walkins.length && walkins.every((j) => j.walkin.day === tomorrow()))
  assert.equal((await titles(`q=${encodeURIComponent("zzz' OR 'a'='a")}`)).length, 0)
})

test('a seeker gets match scores with reasons', async () => {
  const asha = await s.loginAs('seeker')
  const { body } = await asha.get('/api/jobs?sort=match&radius=5')
  assert.equal(body.jobs[0].title, 'Software Intern')
  assert.deepEqual(body.jobs[0].match.missing, [])
  assert.deepEqual(body.jobs[0].match.related, ['Git'])
  const scores = body.jobs.map((j) => j.match.score)
  assert.deepEqual(scores, scores.toSorted((a, b) => b - a))
})

test('sign up, sign in and sign out', async () => {
  const c = s.client()
  assert.equal((await c.post('/api/signup', newUser(1, { password: 'short' }))).status, 400)
  const made = await c.post('/api/signup', newUser(1, { skills: ['reactjs', 'React'] }))
  assert.equal(made.status, 201)
  assert.deepEqual(made.body.user.skills, ['React'])
  assert.equal(made.body.user.password, undefined)
  assert.equal((await s.client().post('/api/signup', newUser(1, { email: 'P1@example.com' }))).status, 409)
  assert.equal((await s.client().post('/api/login', { email: 'p1@example.com', password: 'wrong-one' })).status, 401)
  const old = c.cookie()
  await c.post('/api/logout')
  const again = await fetch(`${s.url}/api/session`, { headers: { cookie: old } })
  assert.equal((await again.json()).user, null)
  assert.equal((await s.client().post('/api/signup', newUser(2, { role: 'employer' }))).status, 400)
})

test('requests from other websites are refused', async () => {
  const res = await s.client().post('/api/login', {}, { origin: 'https://evil.example' })
  assert.equal(res.status, 403)
})

test('apply once, employer decides, seeker sees it', async () => {
  const id = s.jobId('Graphic Designer')
  const asha = await s.loginAs('seeker')
  const studio = await s.loginAs('studio')
  assert.equal((await asha.post(`/api/jobs/${id}/apply`, { note: 'Hello' })).status, 201)
  assert.equal((await asha.post(`/api/jobs/${id}/apply`)).status, 409)
  const { body } = await studio.get(`/api/hire/${id}`)
  assert.equal(body.applicants[0].name, 'Asha Devi')
  assert.equal(body.applicants[0].km, 2.3)
  const raw = JSON.stringify(body.applicants)
  assert.ok(!/"lat"|"lng"|"area"|email|password/.test(raw), 'the exact place and email of a seeker stay private')
  assert.equal((await studio.put(`/api/hire/${id}/applicants/${asha.user.id}`, { status: 'hired' })).status, 200)
  const mine = (await asha.get('/api/activity')).body.applications.find((j) => j.id === id)
  assert.equal(mine.status, 'hired')
})

test('nobody can open or change the jobs of others', async () => {
  const id = s.jobId('Graphic Designer')
  const [shop, asha] = await Promise.all([s.loginAs('shop'), s.loginAs('seeker')])
  assert.equal((await shop.get(`/api/hire/${id}`)).status, 403)
  assert.equal((await shop.put(`/api/jobs/${id}/open`, { open: false })).status, 403)
  assert.equal((await shop.put(`/api/hire/${id}/applicants/${asha.user.id}`, { status: 'rejected' })).status, 403)
  assert.equal((await asha.post('/api/jobs', newJob())).status, 403)
  assert.equal((await shop.post(`/api/jobs/${id}/apply`)).status, 403)
  assert.equal((await s.client().post(`/api/jobs/${id}/apply`)).status, 401)
  assert.equal((await s.client().get('/api/activity')).status, 401)
})

test('post, find, close', async () => {
  const shop = await s.loginAs('shop')
  const made = await shop.post('/api/jobs', newJob({ walkin: { day: tomorrow(), starts: '10:00', ends: '12:00', place: 'At the shop', seats: 1 } }))
  assert.equal(made.status, 201)
  const find = async () => (await s.client().get(`/api/jobs?${here}&radius=1&q=tailor`)).body.jobs
  assert.deepEqual((await find()).map((j) => [j.id, j.skills]), [[made.body.id, ['Tailoring']]])
  await shop.put(`/api/jobs/${made.body.id}/open`, { open: false })
  assert.equal((await find()).length, 0)
  assert.equal((await s.client().get(`/api/jobs/${made.body.id}`)).status, 404)
  assert.equal((await (await s.loginAs('ravi')).post(`/api/jobs/${made.body.id}/apply`)).status, 409)
})

test('jobs that ask workers for money are refused', async () => {
  const shop = await s.loginAs('shop')
  for (const words of ['Pay a registration fee of 500 before you start.', 'A refundable deposit is needed for the uniform.', 'Send Rs 300 to confirm your place today.']) {
    assert.equal((await shop.post('/api/jobs', newJob({ description: words }))).status, 400, words)
  }
  assert.equal((await shop.post('/api/jobs', newJob({ description: 'No registration fee. We pay every week.' }))).status, 201)
  assert.equal((await shop.post('/api/jobs', newJob({ payMin: 20000 }))).status, 400)
})

test('interview tokens are unique, limited and only for open interviews', async () => {
  const shop = await s.loginAs('shop')
  const { id } = (await shop.post('/api/jobs', newJob({ title: 'Token test', walkin: { day: tomorrow(), starts: '10:00', ends: '12:00', place: 'At the shop', seats: 2 } }))).body
  const people = await Promise.all(['seeker', 'ravi', 'meena'].map(s.loginAs))
  const got = await Promise.all(people.map((p) => p.post(`/api/jobs/${id}/token`)))
  assert.deepEqual(got.map((r) => r.status).sort(), [201, 201, 409])
  assert.deepEqual(got.map((r) => r.body.number).filter(Boolean).sort(), [1, 2])
  const winner = people[got.findIndex((r) => r.body.number === 1)]
  assert.equal((await winner.post(`/api/jobs/${id}/token`)).body.number, 1, 'asking twice gives the same token')
  assert.equal((await shop.get(`/api/hire/${id}`)).body.queue.length, 2)
  assert.equal((await shop.put(`/api/jobs/${id}/walkin`, { day: '2020-01-01', starts: '10:00', ends: '12:00', place: 'At the shop', seats: 5 })).status, 400)
  s.db.run('UPDATE walkins SET day = ? WHERE job_id = ?', '2020-01-01', id)
  assert.equal((await people[2].post(`/api/jobs/${id}/token`)).status, 409)
})

test('chat arrives at once, and only for the two people in it', async () => {
  const [asha, tech, shop] = await Promise.all(['seeker', 'tech', 'shop'].map(s.loginAs))
  const { id } = (await asha.post('/api/chats', { jobId: s.jobId('Software Intern') })).body
  const socketOf = (user) => connect(s.url, { extraHeaders: { cookie: user.cookie() }, transports: ['websocket'] })
  const [forTech, forShop] = [socketOf(tech), socketOf(shop)]
  await Promise.all([forTech, forShop].map((x) => new Promise((done) => x.on('connect', done))))
  let leaked = false
  forShop.on('message', () => (leaked = true))
  const arrived = new Promise((done) => forTech.on('message', done))
  await asha.post(`/api/chats/${id}`, { body: '<b>See you tomorrow</b>' })
  assert.equal((await arrived).body, '<b>See you tomorrow</b>')
  assert.equal((await shop.get(`/api/chats/${id}`)).status, 404)
  assert.equal((await shop.post(`/api/chats/${id}`, { body: 'Hi' })).status, 404)
  assert.equal((await tech.get('/api/session')).body.unread, 1)
  await tech.get(`/api/chats/${id}`)
  assert.equal((await tech.get('/api/session')).body.unread, 0)
  assert.equal(leaked, false)
  forTech.close()
  forShop.close()
})

test('sockets need a sign-in, and employers cannot write to strangers', async () => {
  const socket = connect(s.url, { transports: ['websocket'], reconnection: false })
  assert.match((await new Promise((done) => socket.on('connect_error', done))).message, /sign in/)
  socket.close()
  const [studio, john] = await Promise.all(['studio', 'john'].map(s.loginAs))
  assert.equal((await studio.post('/api/chats', { jobId: s.jobId('Graphic Designer'), seekerId: john.user.id })).status, 403)
})

test('sign-in attempts are limited', async () => {
  const strict = await startServer({ limits: true })
  const c = strict.client()
  const tries = await Promise.all(Array.from({ length: 31 }, () => c.post('/api/login', { email: 'a@b.co', password: 'x' })))
  assert.equal(tries.filter((t) => t.status === 429).length, 1)
  strict.close()
})

test('interview times follow Indian time, and old demo interviews move on', () => {
  assert.deepEqual(indiaNow(new Date('2026-12-28T19:00:00Z')), { day: '2026-12-29', time: '00:30' })
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  const w = { day: '2026-12-29', starts: '10:00', ends: '12:00' }
  assert.deepEqual(['09:59', '10:00', '12:00'].map((time) => walkinState(w, { day: '2026-12-29', time })), ['today', 'now', 'over'])
  s.db.run("UPDATE walkins SET day = '2020-01-01'")
  refreshDemoDates(s.db)
  assert.ok(s.db.all('SELECT * FROM walkins').every((x) => walkinState(x) !== 'over'))
})
