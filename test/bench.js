// How long does a search with match scores take when there are many jobs? Run with: npm run bench
import { startServer } from './helpers.js'

const s = await startServer()
const count = 5000
const { id } = s.db.get("SELECT id FROM users WHERE role = 'employer'")
const samples = s.db.all('SELECT * FROM jobs')
s.db.transaction(() => {
  for (let i = 0; i < count; i++) {
    const j = samples[i % samples.length]
    s.db.run('INSERT INTO jobs (employer_id, title, category, type, description, skills, pay_min, pay_max, pay_per, pay_month, openings, area, lat, lng, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, j.title, j.category, j.type, j.description, j.skills, j.pay_min, j.pay_max, j.pay_per, j.pay_month, 1, j.area, 16.3035 + (Math.random() - 0.5) * 0.4, 80.4378 + (Math.random() - 0.5) * 0.4, j.created_at)
  }
})
const asha = await s.loginAs('seeker')
for (const radius of [5, 20]) {
  const times = []
  let total
  for (let i = 0; i < 30; i++) {
    const start = performance.now()
    total = (await asha.get(`/api/jobs?sort=match&radius=${radius}`)).body.total
    times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  console.log(`${count} jobs in the database, ${total} within ${radius} km: median ${times[15].toFixed(0)} ms, slowest ${times[29].toFixed(0)} ms`)
}
s.close()
