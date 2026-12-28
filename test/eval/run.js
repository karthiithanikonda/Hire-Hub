// Measures the search: words only, against words plus meaning. Run with: npm run eval
import { loadAi, similarity, jobVector } from '../../server/ai.js'
import { createApp, sameTopic } from '../../server/app.js'
import { openDb } from '../../server/db.js'
import { demoEmail, demoPassword, seedDemo } from '../../server/demo.js'
import { check, tune } from './searches.js'

const measure = (rows) => {
  const real = rows.filter((r) => r.right.length)
  const none = rows.filter((r) => !r.right.length)
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length
  const share = (x) => `${Math.round(x * 100)}%`
  return {
    'first result is right': share(mean(real.map((r) => Number(r.right.includes(r.got[0]))))),
    'right job in the first 3': share(mean(real.map((r) => Number(r.got.slice(0, 3).some((t) => r.right.includes(t)))))),
    'right jobs found at all': share(mean(real.map((r) => r.right.filter((t) => r.got.includes(t)).length / r.right.length))),
    'results that are right': share(real.flatMap((r) => r.got.filter((t) => r.right.includes(t))).length / Math.max(1, real.flatMap((r) => r.got).length)),
    'correctly empty': `${none.filter((r) => !r.got.length).length} of ${none.length}`,
  }
}

const model = await loadAi()
const db = openDb(':memory:')
await seedDemo(db)

if (process.argv.includes('--tune')) {
  const jobs = await Promise.all(db.all('SELECT * FROM jobs').map(async (j) => ({ title: j.title, vector: await jobVector(model, { ...j, skills: JSON.parse(j.skills) }) })))
  for (const limit of [0.22, 0.25, 0.28, 0.31, 0.34, 0.37]) {
    const rows = await Promise.all(tune.map(async ([q, right]) => {
      const v = await model.embed(q)
      const list = jobs.map((j) => ({ ...j, s: similarity(v, j.vector) })).sort((a, b) => b.s - a.s)
      return { right, got: list.filter((j) => j.s >= Math.max(limit, 0.75 * list[0].s)).map((j) => j.title) }
    }))
    console.log(limit, JSON.stringify(measure(rows)))
  }
  process.exit()
}

const show = process.argv.includes('--show')
for (const [name, ai] of [['words only', null], ['words and meaning', model]]) {
  const { server, io } = await createApp(db, { ai, limits: false })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${server.address().port}/api/jobs?lat=16.3035&lng=80.4378&radius=20&sort=fit&q=`
  const rows = await Promise.all(check.map(async ([q, right]) => ({ q, right, got: (await (await fetch(url + encodeURIComponent(q))).json()).jobs.map((j) => j.title) })))
  console.log(`\n${name} (${check.length} searches, limit ${sameTopic})`)
  console.table(measure(rows))
  if (show) for (const r of rows) console.log(r.right.includes(r.got[0]) || (!r.right.length && !r.got.length) ? '  ok ' : ' BAD ', r.q, '->', r.got.slice(0, 4).join(' | '))
  io.close()
  server.closeAllConnections()
}

// Which of the demo job seekers fits which job best?
console.log('\nBest jobs by score')
for (const who of ['seeker', 'ravi', 'meena', 'john']) {
  const { server, io } = await createApp(db, { ai: model, limits: false })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${server.address().port}`
  const login = await fetch(`${url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: demoEmail(who), password: demoPassword }) })
  const cookie = login.headers.getSetCookie()[0].split(';')[0]
  const { jobs } = await (await fetch(`${url}/api/jobs?sort=match&radius=10`, { headers: { cookie } })).json()
  console.log(`  ${who}: ${jobs.slice(0, 4).map((j) => `${j.title} ${j.match.score}`).join(', ')}`)
  io.close()
  server.closeAllConnections()
}

// How well does the skill reader understand sentences that do not name the skill?
const { readSkills } = await import('../../server/skillReader.js')
const { check: sentences } = await import('./sentences.js')
let [right, found, wanted, quiet] = [0, 0, 0, 0]
for (const [text, skills] of sentences) {
  const got = (await readSkills(text, model)).map((s) => s.name)
  right += got.filter((s) => skills.includes(s)).length
  found += got.length
  if (skills.length) wanted += Number(got.some((s) => skills.includes(s)))
  else quiet += Number(!got.length)
  if (show) console.log('  ', text, '->', got.join(', '))
}
const withSkill = sentences.filter(([, s]) => s.length).length
console.log(`\nSkill reader (${sentences.length} sentences): a right skill in ${wanted} of ${withSkill}, ${right} of ${found} suggestions right, silent on ${quiet} of ${sentences.length - withSkill} sentences without a skill`)
