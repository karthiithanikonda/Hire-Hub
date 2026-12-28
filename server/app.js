import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import compression from 'compression'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import { Server } from 'socket.io'
import { bearing, box, distanceKm } from '../shared/geo.js'
import { adviseSkills, buildIdf, matchJob, wordFit } from '../shared/match.js'
import { monthlyPay, parseQuery } from '../shared/query.js'
import { canonical } from '../shared/skills.js'
import { jobVector, personVector, similarity } from './ai.js'
import { checkPassword, createSessions, hashPassword, sameOrigin } from './auth.js'
import { readPdf } from './pdf.js'
import * as rules from './rules.js'
import { readSkills } from './skillReader.js'
import { addDays, indiaNow, walkinState } from './time.js'

class HttpError extends Error {
  constructor(status, message, fields) {
    super(message)
    Object.assign(this, { status, fields })
  }
}
const fail = (status, message, fields) => {
  throw new HttpError(status, message, fields)
}
const check = (schema, data) => {
  const result = schema.safeParse(data)
  if (result.success) return result.data
  const fields = Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message]))
  return fail(400, result.error.issues[0].message, fields)
}
// A job counts as "about the same thing" when it is this similar to the search, and at least 75% as similar
// as the best job. Both limits were chosen with test/eval, see docs/AI.md.
export const sameTopic = 0.28
const nearBest = 0.75
const round = (km) => Math.round(km * 10) / 10

export async function createApp(db, { ai = null, secure = false, trustProxy = false, limits = true, dist } = {}) {
  const app = express()
  const server = createServer(app)
  const sessions = createSessions(db, { secure })
  const io = new Server(server, { allowRequest: (req, done) => done(null, sameOrigin(req.headers)), maxHttpBufferSize: 10000 })
  const tell = (userId, event, data) => io.to(`user:${userId}`).emit(event, data)

  // ---------- Meaning of texts ----------
  // Vectors are kept in memory, because every search compares many of them.
  const vectors = { users: new Map(), jobs: new Map() }
  const read = { users: personVector, jobs: jobVector }
  const learn = async (table, id, row) => {
    const vector = ai && (await read[table](ai, row))
    db.run(`UPDATE ${table} SET vector = ? WHERE id = ?`, vector ? new Uint8Array(vector.buffer) : null, id)
    if (vector) vectors[table].set(id, vector)
    else vectors[table].delete(id)
  }
  if (ai) {
    for (const table of ['users', 'jobs']) {
      for (const row of db.all(`SELECT * FROM ${table}`)) {
        if (row.vector) vectors[table].set(row.id, new Float32Array(row.vector.slice().buffer))
        else if (row.role !== 'employer') await learn(table, row.id, { ...row, skills: JSON.parse(row.skills) })
      }
    }
  }

  if (trustProxy) app.set('trust proxy', 1)
  app.use(
    helmet({
      // The map server needs to see which site asks for a tile, so the referrer cannot be empty.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      strictTransportSecurity: secure,
      contentSecurityPolicy: {
        directives: {
          imgSrc: ["'self'", 'data:', 'https://tile.openstreetmap.org'],
          fontSrc: ["'self'", 'data:'],
          upgradeInsecureRequests: secure ? [] : null,
        },
      },
    }),
  )
  app.use((req, res, next) => {
    res.set('Permissions-Policy', 'camera=(), payment=(), usb=(), geolocation=(self), microphone=(self)')
    next()
  })
  app.use(compression())
  app.use(express.json({ limit: '50kb' }))
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'GET' && !sameOrigin(req.headers)) fail(403, 'This request came from another website')
    req.user = sessions.user(req.headers)
    next()
  })

  const guard = (max) => rateLimit({ windowMs: 15 * 60000, limit: limits ? max : 1e9, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many tries. Please wait a few minutes.' } })
  const need = (role) => (req, res, next) => {
    if (!req.user) fail(401, 'Please sign in first')
    if (role && req.user.role !== role) fail(403, role === 'seeker' ? 'This is for job seekers' : 'This is for employers')
    next()
  }

  // ---------- Accounts ----------
  const me = (u) => ({
    id: u.id, role: u.role, name: u.name, business: u.business, email: u.email, about: u.about, skills: u.skills,
    types: u.types, area: u.area, lat: u.lat, lng: u.lng, radius: u.radius, demo: Boolean(u.demo),
  })
  const unread = (userId) =>
    db.get('SELECT COUNT(*) n FROM messages m JOIN chats c ON c.id = m.chat_id WHERE (c.seeker_id = ? OR c.employer_id = ?) AND m.sender_id <> ? AND m.seen = 0', userId, userId, userId).n
  const session = (user) => ({ user: user ? me(user) : null, unread: user ? unread(user.id) : 0 })

  app.get('/api/session', (req, res) => res.json(session(req.user)))

  app.post('/api/signup', guard(20), async (req, res) => {
    const u = check(rules.signup, req.body)
    const password = await hashPassword(u.password)
    if (db.get('SELECT 1 FROM users WHERE email = ?', u.email)) fail(409, 'This email already has an account', { email: 'This email already has an account' })
    const { lastInsertRowid } = db.run(
      'INSERT INTO users (role, name, business, email, password, about, skills, types, area, lat, lng, radius, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      u.role, u.name, u.business, u.email, password, u.about, JSON.stringify(u.skills), JSON.stringify(u.types), u.area, u.lat, u.lng, u.radius, new Date().toISOString(),
    )
    if (u.role === 'seeker') await learn('users', lastInsertRowid, u)
    sessions.start(res, lastInsertRowid)
    res.status(201).json(session({ ...u, id: lastInsertRowid }))
  })

  const nobody = hashPassword('nobody') // compared when the email is unknown, so both cases take the same time
  app.post('/api/login', guard(30), async (req, res) => {
    const { email, password } = check(rules.login, req.body)
    const user = db.get('SELECT * FROM users WHERE email = ?', email)
    const ok = await checkPassword(password, user?.password ?? (await nobody))
    if (!user || !ok) fail(401, 'Email or password is wrong')
    sessions.start(res, user.id)
    res.json(session({ ...user, skills: JSON.parse(user.skills), types: JSON.parse(user.types) }))
  })

  app.post('/api/logout', (req, res) => {
    if (req.user) io.in(`user:${req.user.id}`).disconnectSockets()
    sessions.end(req, res)
    res.json({})
  })

  app.put('/api/me', need(), async (req, res) => {
    const u = check(rules.profile, req.body)
    if (req.user.role === 'employer' && u.business.length < 2) fail(400, 'Enter the name of your business', { business: 'Enter the name of your business' })
    db.run('UPDATE users SET name=?, business=?, about=?, skills=?, types=?, area=?, lat=?, lng=?, radius=? WHERE id=?',
      u.name, u.business, u.about, JSON.stringify(u.skills), JSON.stringify(u.types), u.area, u.lat, u.lng, u.radius, req.user.id)
    if (req.user.role === 'seeker') await learn('users', req.user.id, u)
    res.json(session({ ...req.user, ...u }))
  })

  // The public demo accounts are shared, so nobody may lock others out of them.
  const ownAccount = async (req, password) => {
    if (req.user.demo) fail(403, 'This does not work with a demo account')
    if (!(await checkPassword(password, req.user.password))) fail(400, 'The password is wrong', { password: 'The password is wrong' })
  }
  app.put('/api/me/password', guard(20), need(), async (req, res) => {
    const { old, password } = check(rules.newPassword, req.body)
    await ownAccount(req, old)
    db.run('UPDATE users SET password = ? WHERE id = ?', await hashPassword(password), req.user.id)
    db.run('DELETE FROM sessions WHERE user_id = ?', req.user.id) // signs out all other devices
    io.in(`user:${req.user.id}`).disconnectSockets()
    sessions.start(res, req.user.id)
    res.json({})
  })
  app.delete('/api/me', guard(20), need(), async (req, res) => {
    await ownAccount(req, check(rules.goodbye, req.body).password)
    for (const { id } of db.all('SELECT id FROM jobs WHERE employer_id = ?', req.user.id)) vectors.jobs.delete(id)
    vectors.users.delete(req.user.id)
    db.run('DELETE FROM users WHERE id = ?', req.user.id) // jobs, applications, chats and sessions go with it
    jobsChanged()
    io.in(`user:${req.user.id}`).disconnectSockets()
    sessions.end(req, res)
    res.json({})
  })

  // ---------- Reading skills from a text or a resume ----------
  const reader = rateLimit({ windowMs: 60000, limit: limits ? 30 : 1e9, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many texts at once. Please wait a minute.' } })
  app.post('/api/skills', reader, async (req, res) => {
    const { text } = check(rules.reading, req.body)
    res.json({ skills: await readSkills(text, ai) })
  })
  app.post('/api/resume', reader, express.raw({ type: 'application/pdf', limit: '3mb' }), async (req, res) => {
    // The first bytes of every PDF are the same. The file is read in memory and never saved.
    if (!Buffer.isBuffer(req.body) || req.body.subarray(0, 5).toString() !== '%PDF-') fail(400, 'Choose a PDF file')
    const text = await readPdf(req.body).catch(() => fail(400, 'This PDF could not be read'))
    if (text.trim().length < 30) fail(400, 'No text found. A photo or scan of a resume cannot be read')
    res.json({ skills: await readSkills(text, ai) })
  })

  // ---------- Jobs ----------
  const jobSelect = `SELECT j.*, u.business, w.id walkin_id, w.day, w.starts, w.ends, w.place, w.seats,
    (SELECT COUNT(*) FROM tokens t WHERE t.walkin_id = w.id) taken
    FROM jobs j JOIN users u ON u.id = j.employer_id LEFT JOIN walkins w ON w.job_id = j.id`

  const jobView = (row, from, now) => ({
    id: row.id, employerId: row.employer_id, business: row.business, title: row.title, category: row.category, type: row.type,
    description: row.description, skills: JSON.parse(row.skills), payMin: row.pay_min, payMax: row.pay_max, payPer: row.pay_per,
    openings: row.openings, area: row.area, lat: row.lat, lng: row.lng, open: Boolean(row.open), createdAt: row.created_at,
    km: from ? distanceKm(from, row) : null,
    bearing: from ? Math.round(bearing(from, row)) : null,
    walkin: row.walkin_id
      ? { id: row.walkin_id, day: row.day, starts: row.starts, ends: row.ends, place: row.place, seats: row.seats, taken: row.taken, state: walkinState(row, now) }
      : null,
  })

  // Word weights change only when the list of jobs changes.
  let idf = null
  const jobsChanged = () => (idf = null)
  const getIdf = () => (idf ??= buildIdf(db.all('SELECT title, category, description, skills FROM jobs WHERE open = 1').map((j) => ({ ...j, skills: JSON.parse(j.skills) }))))
  /** 0 to 1. Unrelated texts reach about 0.1 and very close ones about 0.6, so this range is stretched. */
  const textFit = (person, job) => {
    const [a, b] = [vectors.users.get(person.id), vectors.jobs.get(job.id)]
    return a && b ? Math.max(0, Math.min(1, (similarity(a, b) - 0.1) / 0.5)) : wordFit(person, job, getIdf())
  }
  const match = (person, job) => matchJob(person, job, textFit(person, job))
  const withMatch = (job, user) => (user?.role === 'seeker' ? { ...job, match: match(user, job) } : job)
  const finish = (job) => ({ ...job, km: job.km === null ? null : round(job.km) })

  app.get('/api/jobs', async (req, res) => {
    const f = check(rules.search, req.query)
    const from = f.lat !== undefined && f.lng !== undefined ? { lat: f.lat, lng: f.lng } : req.user
    if (!from) fail(400, 'Choose a place first')
    const asked = parseQuery(f.q)
    const radius = asked.radius ?? f.radius ?? req.user?.radius ?? 5
    const wantedTypes = asked.types.length ? asked.types : f.types
    const minPay = asked.minPay ?? f.minPay ?? 0
    const walkinDay = asked.walkin ?? f.walkin
    const now = indiaNow()
    const area = box(from, radius)
    const needles = asked.text.split(' ').filter(Boolean)

    let jobs = db
      .all(`${jobSelect} WHERE j.open = 1 AND j.lat BETWEEN ? AND ? AND j.lng BETWEEN ? AND ? AND j.pay_month >= ?`, area.south, area.north, area.west, area.east, minPay)
      .map((row) => jobView(row, from, now))
      .filter((j) => j.km <= radius)
      .filter((j) => !wantedTypes.length || wantedTypes.includes(j.type))
      .filter((j) => {
        if (!walkinDay) return true
        if (!j.walkin || j.walkin.state === 'over') return false
        return walkinDay === 'any' || j.walkin.day === (walkinDay === 'today' ? now.day : addDays(now.day, 1))
      })
    if (needles.length) {
      const skill = canonical(asked.text).toLowerCase()
      const meaning = ai && (await ai.embed(asked.text))
      jobs = jobs
        .map((j) => {
          const text = `${j.title} ${j.business} ${j.category} ${j.area} ${j.skills.join(' ')} ${j.description}`.toLowerCase()
          const words = needles.every((n) => text.includes(n)) || j.skills.some((s) => s.toLowerCase() === skill)
          const close = meaning && vectors.jobs.has(j.id) ? similarity(meaning, vectors.jobs.get(j.id)) : 0
          return { ...j, found: words ? 'words' : 'meaning', close, fit: (words ? 1 : 0) + close }
        })
      const limit = Math.max(sameTopic, nearBest * Math.max(0, ...jobs.map((j) => j.close)))
      jobs = jobs.filter((j) => j.found === 'words' || j.close >= limit)
    }
    jobs = jobs.map((j) => withMatch(j, req.user))
    const plain = req.user?.role === 'seeker' ? 'match' : 'near'
    const sort = f.sort === 'fit' && !needles.length ? plain : (f.sort ?? 'near')
    const order = {
      fit: (a, b) => b.fit - a.fit,
      near: (a, b) => a.km - b.km,
      match: (a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0) || a.km - b.km,
      pay: (a, b) => monthlyPay(b.payMax, b.payPer) - monthlyPay(a.payMax, a.payPer),
      new: (a, b) => b.createdAt.localeCompare(a.createdAt),
    }[sort]
    jobs.sort(order)
    const saved = new Set(req.user ? db.all('SELECT job_id FROM saved WHERE seeker_id = ?', req.user.id).map((s) => s.job_id) : [])
    res.json({
      total: jobs.length,
      jobs: jobs.slice(0, 100).map(({ fit: _fit, close: _close, ...j }) => ({ ...finish(j), saved: saved.has(j.id) })),
      used: { radius, types: wantedTypes, minPay, walkin: walkinDay ?? null, text: asked.text },
    })
  })

  const findJob = (id, from) => {
    const row = /^\d{1,12}$/.test(id) && db.get(`${jobSelect} WHERE j.id = ?`, Number(id))
    return row ? jobView(row, from, indiaNow()) : fail(404, 'This job does not exist')
  }
  const ownJob = (req) => {
    const job = findJob(req.params.id)
    if (job.employerId !== req.user.id) fail(403, 'This is not your job')
    return job
  }

  app.get('/api/jobs/:id', (req, res) => {
    const at = check(rules.search, req.query)
    const from = at.lat !== undefined && at.lng !== undefined ? at : req.user
    const job = findJob(req.params.id, from)
    const mine = req.user?.id === job.employerId
    const mark = {}
    if (req.user?.role === 'seeker') {
      mark.application = db.get('SELECT status, created_at createdAt FROM applications WHERE job_id = ? AND seeker_id = ?', job.id, req.user.id) ?? null
      mark.saved = Boolean(db.get('SELECT 1 FROM saved WHERE job_id = ? AND seeker_id = ?', job.id, req.user.id))
      mark.token = job.walkin ? db.get('SELECT number FROM tokens WHERE walkin_id = ? AND seeker_id = ?', job.walkin.id, req.user.id)?.number ?? null : null
    }
    // A closed job stays visible to its owner and to people who applied.
    if (!job.open && !mine && !mark.application) fail(404, 'This job is closed')
    res.json({ ...finish(from ? withMatch(job, req.user) : job), ...mark, mine })
  })

  app.get('/api/jobs/:id/similar', (req, res) => {
    const job = findJob(req.params.id)
    const mine = vectors.jobs.get(job.id)
    if (!mine) return res.json([])
    const at = check(rules.search, req.query)
    const from = at.lat !== undefined && at.lng !== undefined ? at : (req.user ?? job)
    const area = box(from, 20)
    const now = indiaNow()
    res.json(
      db.all(`${jobSelect} WHERE j.open = 1 AND j.id <> ? AND j.lat BETWEEN ? AND ? AND j.lng BETWEEN ? AND ?`, job.id, area.south, area.north, area.west, area.east)
        .filter((row) => vectors.jobs.has(row.id))
        .map((row) => ({ row, close: similarity(mine, vectors.jobs.get(row.id)) }))
        .filter((x) => x.close >= sameTopic)
        .sort((a, b) => b.close - a.close)
        .slice(0, 3)
        .map(({ row }) => finish(withMatch(jobView(row, from, now), req.user))),
    )
  })

  const saveWalkin = (jobId, w) => {
    if (walkinState(w) === 'over') fail(400, 'The interview time is already over', { 'walkin.day': 'Choose a later time' })
    db.run(`INSERT INTO walkins (job_id, day, starts, ends, place, seats) VALUES (?,?,?,?,?,?)
      ON CONFLICT (job_id) DO UPDATE SET day=excluded.day, starts=excluded.starts, ends=excluded.ends, place=excluded.place, seats=excluded.seats`,
      jobId, w.day, w.starts, w.ends, w.place, w.seats)
  }

  app.post('/api/jobs', need('employer'), async (req, res) => {
    const j = check(rules.job, req.body)
    const id = db.transaction(() => {
      const { lastInsertRowid } = db.run(
        'INSERT INTO jobs (employer_id, title, category, type, description, skills, pay_min, pay_max, pay_per, pay_month, openings, area, lat, lng, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        req.user.id, j.title, j.category, j.type, j.description, JSON.stringify(j.skills), j.payMin, j.payMax, j.payPer, monthlyPay(j.payMax, j.payPer), j.openings, j.area, j.lat, j.lng, new Date().toISOString(),
      )
      if (j.walkin) saveWalkin(lastInsertRowid, j.walkin)
      return lastInsertRowid
    })
    await learn('jobs', id, j)
    jobsChanged()
    res.status(201).json({ id })
  })

  app.put('/api/jobs/:id/open', need('employer'), (req, res) => {
    const job = ownJob(req)
    db.run('UPDATE jobs SET open = ? WHERE id = ?', req.body?.open ? 1 : 0, job.id)
    jobsChanged()
    res.json({})
  })

  app.put('/api/jobs/:id/walkin', need('employer'), (req, res) => {
    const job = ownJob(req)
    const w = check(rules.walkin, req.body)
    if (job.walkin && w.seats < job.walkin.taken) fail(400, `${job.walkin.taken} people already have a token`)
    saveWalkin(job.id, w)
    if (job.walkin) {
      for (const t of db.all('SELECT seeker_id FROM tokens WHERE walkin_id = ?', job.walkin.id)) tell(t.seeker_id, 'notice', { text: `${job.business} changed the interview time for ${job.title}`, to: `/jobs/${job.id}` })
    }
    res.json({})
  })

  // ---------- Job seekers ----------
  const openJob = (req) => {
    const job = findJob(req.params.id, req.user)
    return job.open ? job : fail(409, 'This job is closed')
  }

  app.post('/api/jobs/:id/apply', need('seeker'), (req, res) => {
    const job = openJob(req)
    const { note } = check(rules.apply, req.body ?? {})
    const { changes } = db.run('INSERT OR IGNORE INTO applications (job_id, seeker_id, note, created_at) VALUES (?,?,?,?)', job.id, req.user.id, note, new Date().toISOString())
    if (!changes) fail(409, 'You already applied for this job')
    tell(job.employerId, 'notice', { text: `${req.user.name} applied for ${job.title}`, to: `/hire/${job.id}` })
    res.status(201).json({})
  })

  app.put('/api/jobs/:id/saved', need('seeker'), (req, res) => {
    const job = findJob(req.params.id)
    if (req.body?.saved) db.run('INSERT OR IGNORE INTO saved VALUES (?, ?)', job.id, req.user.id)
    else db.run('DELETE FROM saved WHERE job_id = ? AND seeker_id = ?', job.id, req.user.id)
    res.json({})
  })

  app.post('/api/jobs/:id/token', need('seeker'), (req, res) => {
    const job = openJob(req)
    if (!job.walkin || job.walkin.state === 'over') fail(409, 'This job has no open walk-in interview')
    const number = db.transaction(() => {
      const { id, seats } = job.walkin
      const mine = db.get('SELECT number FROM tokens WHERE walkin_id = ? AND seeker_id = ?', id, req.user.id)
      if (mine) return mine.number
      const { n, last } = db.get('SELECT COUNT(*) n, COALESCE(MAX(number), 0) last FROM tokens WHERE walkin_id = ?', id)
      if (n >= seats) fail(409, 'All interview tokens are taken')
      db.run('INSERT INTO tokens VALUES (?, ?, ?)', id, req.user.id, last + 1)
      return last + 1
    })
    tell(job.employerId, 'notice', { text: `${req.user.name} took interview token ${number} for ${job.title}`, to: `/hire/${job.id}` })
    res.status(201).json({ number })
  })

  app.delete('/api/jobs/:id/token', need('seeker'), (req, res) => {
    const job = findJob(req.params.id)
    if (job.walkin) db.run('DELETE FROM tokens WHERE walkin_id = ? AND seeker_id = ?', job.walkin.id, req.user.id)
    res.json({})
  })

  app.get('/api/activity', need('seeker'), (req, res) => {
    const now = indiaNow()
    const load = (sql) => db.all(sql, req.user.id).map((row) => ({ ...finish(withMatch(jobView(row, req.user, now), req.user)), status: row.status, token: row.number, appliedAt: row.applied_at }))
    const extra = (columns, join) => jobSelect.replace(' FROM jobs j', `, ${columns} FROM jobs j`) + ` ${join}`
    res.json({
      applications: load(extra('a.status, a.created_at applied_at', 'JOIN applications a ON a.job_id = j.id WHERE a.seeker_id = ? ORDER BY a.created_at DESC')),
      tokens: load(extra('t.number', 'JOIN tokens t ON t.walkin_id = w.id WHERE t.seeker_id = ? ORDER BY w.day, w.starts')),
      saved: load(`${jobSelect} JOIN saved s ON s.job_id = j.id WHERE s.seeker_id = ? AND j.open = 1`),
    })
  })

  app.get('/api/advice', need('seeker'), (req, res) => {
    const now = indiaNow()
    const area = box(req.user, req.user.radius)
    const jobs = db.all(`${jobSelect} WHERE j.open = 1 AND j.lat BETWEEN ? AND ? AND j.lng BETWEEN ? AND ?`, area.south, area.north, area.west, area.east)
      .map((row) => jobView(row, req.user, now))
      .filter((j) => j.km <= req.user.radius)
      .map((j) => ({ ...withMatch(j, req.user), textFit: textFit(req.user, j) }))
    res.json(adviseSkills(req.user, jobs))
  })

  // ---------- Employers ----------
  app.get('/api/hire', need('employer'), (req, res) => {
    const now = indiaNow()
    const counts = Object.fromEntries(
      db.all(`SELECT a.job_id id, COUNT(*) total, SUM(a.status = 'applied') fresh, SUM(a.status = 'hired') hired
        FROM applications a JOIN jobs j ON j.id = a.job_id WHERE j.employer_id = ? GROUP BY a.job_id`, req.user.id).map((c) => [c.id, c]))
    res.json(db.all(`${jobSelect} WHERE j.employer_id = ? ORDER BY j.open DESC, j.created_at DESC, j.id DESC`, req.user.id).map((row) => {
      const c = counts[row.id]
      return { ...jobView(row, null, now), applicants: c?.total ?? 0, fresh: c?.fresh ?? 0, hired: c?.hired ?? 0 }
    }))
  })

  app.get('/api/hire/:id', need('employer'), (req, res) => {
    const job = ownJob(req)
    const people = db.all(
      `SELECT u.id, u.name, u.about, u.skills, u.types, u.radius, u.lat, u.lng, a.status, a.note, a.created_at applied_at, t.number
       FROM users u
       LEFT JOIN applications a ON a.seeker_id = u.id AND a.job_id = ?
       LEFT JOIN tokens t ON t.seeker_id = u.id AND t.walkin_id = ?
       WHERE a.job_id IS NOT NULL OR t.walkin_id IS NOT NULL`, job.id, job.walkin?.id ?? null)
    const list = people.map((p) => {
      const person = { id: p.id, skills: JSON.parse(p.skills), types: JSON.parse(p.types), radius: p.radius, about: p.about }
      const km = distanceKm(p, job)
      // Employers see how far away someone lives, never where.
      return { id: p.id, name: p.name, about: p.about, skills: person.skills, km: round(km), status: p.status, note: p.note, appliedAt: p.applied_at, token: p.number, match: match(person, { ...job, km }) }
    })
    res.json({
      job,
      applicants: list.filter((p) => p.status).sort((a, b) => b.match.score - a.match.score),
      queue: list.filter((p) => p.token).sort((a, b) => a.token - b.token),
    })
  })

  app.put('/api/hire/:id/applicants/:seeker', need('employer'), (req, res) => {
    const job = ownJob(req)
    const { status } = check(rules.status, req.body)
    const seeker = Number(req.params.seeker)
    const { changes } = db.run('UPDATE applications SET status = ? WHERE job_id = ? AND seeker_id = ?', status, job.id, seeker)
    if (!changes) fail(404, 'This person did not apply')
    const news = { shortlisted: 'shortlisted you', hired: 'wants to hire you', rejected: 'chose someone else', applied: 'is looking at your application again' }
    tell(seeker, 'notice', { text: `${job.business} ${news[status]} for ${job.title}`, to: '/activity' })
    res.json({})
  })

  // ---------- Chat ----------
  const chatSelect = `SELECT c.*, j.title, e.business, s.name seeker FROM chats c JOIN jobs j ON j.id = c.job_id JOIN users e ON e.id = c.employer_id JOIN users s ON s.id = c.seeker_id`
  const chatView = (c, user) => ({ id: c.id, jobId: c.job_id, title: c.title, other: user.id === c.seeker_id ? c.business : c.seeker })
  const findChat = (req) => {
    const chat = /^\d{1,12}$/.test(req.params.id) && db.get(`${chatSelect} WHERE c.id = ?`, Number(req.params.id))
    if (!chat || ![chat.seeker_id, chat.employer_id].includes(req.user.id)) fail(404, 'This chat does not exist')
    return chat
  }
  const messageView = (m) => ({ id: m.id, chatId: m.chat_id, senderId: m.sender_id, body: m.body, seen: Boolean(m.seen), createdAt: m.created_at })

  // A seeker opens a chat about a job. An employer can only write to people who applied or took a token.
  app.post('/api/chats', need(), (req, res) => {
    const job = findJob(String(req.body?.jobId))
    let seeker = req.user.id
    if (req.user.role === 'employer') {
      if (job.employerId !== req.user.id) fail(403, 'This is not your job')
      seeker = Number(req.body.seekerId)
      const known = db.get('SELECT 1 FROM applications WHERE job_id = ? AND seeker_id = ?', job.id, seeker) || (job.walkin && db.get('SELECT 1 FROM tokens WHERE walkin_id = ? AND seeker_id = ?', job.walkin.id, seeker))
      if (!known) fail(403, 'This person did not apply')
    } else if (!job.open && !db.get('SELECT 1 FROM chats WHERE job_id = ? AND seeker_id = ?', job.id, seeker)) fail(409, 'This job is closed')
    db.run('INSERT OR IGNORE INTO chats (job_id, seeker_id, employer_id) VALUES (?,?,?)', job.id, seeker, job.employerId)
    res.status(201).json({ id: db.get('SELECT id FROM chats WHERE job_id = ? AND seeker_id = ?', job.id, seeker).id })
  })

  app.get('/api/chats', need(), (req, res) => {
    const chats = db.all(`${chatSelect} WHERE c.seeker_id = ? OR c.employer_id = ?`, req.user.id, req.user.id).map((c) => {
      const last = db.get('SELECT * FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 1', c.id)
      const { n } = db.get('SELECT COUNT(*) n FROM messages WHERE chat_id = ? AND sender_id <> ? AND seen = 0', c.id, req.user.id)
      return { ...chatView(c, req.user), last: last ? messageView(last) : null, unread: n }
    })
    res.json(chats.filter((c) => c.last).sort((a, b) => b.last.id - a.last.id))
  })

  const markSeen = (chat, user) => {
    const { changes } = db.run('UPDATE messages SET seen = 1 WHERE chat_id = ? AND sender_id <> ? AND seen = 0', chat.id, user.id)
    if (changes) tell(user.id === chat.seeker_id ? chat.employer_id : chat.seeker_id, 'seen', { chatId: chat.id })
  }

  app.get('/api/chats/:id', need(), (req, res) => {
    const chat = findChat(req)
    markSeen(chat, req.user)
    const messages = db.all('SELECT * FROM (SELECT * FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 200) ORDER BY id', chat.id)
    res.json({ ...chatView(chat, req.user), messages: messages.map(messageView), unread: unread(req.user.id) })
  })

  const writing = rateLimit({ windowMs: 60000, limit: limits ? 40 : 1e9, keyGenerator: (req) => String(req.user.id), standardHeaders: true, legacyHeaders: false, message: { error: 'You are writing very fast. Please wait a moment.' } })
  app.post('/api/chats/:id', need(), writing, (req, res) => {
    const chat = findChat(req)
    const { body } = check(rules.message, req.body)
    const { lastInsertRowid } = db.run('INSERT INTO messages (chat_id, sender_id, body, created_at) VALUES (?,?,?,?)', chat.id, req.user.id, body, new Date().toISOString())
    const message = messageView(db.get('SELECT * FROM messages WHERE id = ?', lastInsertRowid))
    const from = req.user.role === 'employer' ? req.user.business : req.user.name
    tell(chat.seeker_id, 'message', { ...message, from })
    tell(chat.employer_id, 'message', { ...message, from })
    res.status(201).json(message)
  })

  app.post('/api/chats/:id/seen', need(), (req, res) => {
    markSeen(findChat(req), req.user)
    res.json({ unread: unread(req.user.id) })
  })

  io.use((socket, next) => {
    const user = sessions.user(socket.handshake.headers)
    if (!user) return next(new Error('Please sign in first'))
    socket.join(`user:${user.id}`)
    next()
  })

  // ---------- Website and errors ----------
  app.use('/api', () => fail(404, 'Not found'))
  if (dist && existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist, { index: false, setHeaders: (res, file) => file.includes(`${path.sep}assets${path.sep}`) && res.set('Cache-Control', 'public, max-age=31536000, immutable') }))
    app.use((req, res) => res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dist }))
  }
  app.use((error, req, res, _next) => {
    const status = error.status ?? 500
    if (status >= 500) console.error(error)
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server' : error.message, fields: error.fields })
  })

  return { app, server, io }
}
