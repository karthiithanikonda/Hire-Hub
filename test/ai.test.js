import assert from 'node:assert/strict'
import { readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { after, before, test } from 'node:test'
import { loadAi, similarity } from '../server/ai.js'
import { openDb } from '../server/db.js'
import { readSkills } from '../server/skillReader.js'
import { startServer } from './helpers.js'

let s
before(async () => (s = await startServer()))
after(() => s.close())

const search = async (server, q) => (await server.client().get(`/api/jobs?lat=16.3035&lng=80.4378&radius=5&sort=fit&q=${encodeURIComponent(q)}`)).body.jobs

/** A small but real PDF with one line of text for each entry. */
function makePdf(lines) {
  const text = `BT /F1 12 Tf 50 750 Td 16 TL ${lines.map((l) => `(${l}) Tj T*`).join(' ')} ET`
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${text.length}>>stream\n${text}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
  let pdf = '%PDF-1.4\n'
  const starts = objects.map((o, i) => {
    const at = pdf.length
    pdf += `${i + 1} 0 obj${o}endobj\n`
    return at
  })
  const table = pdf.length
  pdf += `xref\n0 6\n0000000000 65535 f \n${starts.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`
  return Buffer.from(pdf, 'latin1')
}

test('the model gives the same numbers as the Python version', async () => {
  const ai = await loadAi()
  for (const { text, head } of JSON.parse(readFileSync(new URL('./eval/reference.json', import.meta.url)))) {
    const vector = await ai.embed(text)
    const reference = Float32Array.from(head)
    assert.ok(similarity(vector, reference) > 0.995, text)
  }
})

test('search finds jobs by meaning and says so', async () => {
  const [first] = await search(s, 'repair smartphones')
  assert.equal(first.title, 'Mobile Repair Trainee')
  assert.equal(first.found, 'meaning')
  assert.equal((await search(s, 'electrician'))[0].found, 'words')
  assert.equal((await search(s, 'airline pilot')).length, 0)
})

test('without the model, search and scores still work with words', async () => {
  const plain = await startServer({ ai: false })
  assert.equal((await search(plain, 'repair smartphones')).length, 0)
  assert.equal((await search(plain, 'electrician'))[0].title, 'Electrician')
  const asha = await plain.loginAs('seeker')
  assert.equal((await asha.get('/api/jobs?sort=match')).body.jobs[0].title, 'Software Intern')
  assert.deepEqual((await plain.client().get(`/api/jobs/${plain.jobId('Electrician')}/similar`)).body, [])
  plain.close()
})

test('similar jobs and a new job are found at once', async () => {
  const { body } = await s.client().get(`/api/jobs/${s.jobId('Software Intern')}/similar`)
  assert.equal(body[0].title, 'Junior Web Developer')
  const shop = await s.loginAs('shop')
  await shop.post('/api/jobs', { title: 'Florist', category: 'Shop', type: 'full', description: 'Tie bouquets and garlands for weddings.', skills: [], payMin: 9000, payMax: 9000, payPer: 'month', openings: 1, area: 'Brodipet', lat: 16.3035, lng: 80.4378 })
  assert.equal((await search(s, 'arranging roses'))[0].title, 'Florist')
})

test('skills are read by words and by meaning, with the sentence as proof', async () => {
  const skills = await readSkills('I know Tally. Looked after my grandmother during her illness. I like cricket.', await loadAi())
  assert.deepEqual(skills, [{ name: 'Tally', from: 'words' }, { name: 'Patient care', from: 'meaning', quote: 'Looked after my grandmother during her illness' }])
})

test('a resume is read, other files are refused', async () => {
  const c = s.client()
  const good = await c.pdf(makePdf(['Asha Devi', 'Skills: React.js, MySQL and GitHub', 'Taught small children after school']))
  assert.equal(good.status, 200)
  assert.deepEqual(good.body.skills.filter((x) => x.from === 'words').map((x) => x.name).sort(), ['Git', 'React', 'SQL'])
  assert.ok(good.body.skills.some((x) => x.name === 'Teaching' && x.from === 'meaning'))
  assert.equal((await c.pdf(Buffer.from('hello'))).status, 400)
  assert.equal((await c.pdf(Buffer.from('%PDF-1.7 broken'))).status, 400)
  assert.equal((await c.pdf(makePdf(['Hi']))).status, 400)
  assert.equal((await c.pdf(Buffer.alloc(3.5e6, '%PDF-'))).status, 413)
  assert.equal((await c.get('/api/session')).status, 200, 'the server is still fine')
})

test('advice is for job seekers and only about nearby jobs', async () => {
  const asha = await s.loginAs('seeker')
  const { body } = await asha.get('/api/advice')
  assert.ok(body.length > 0 && body.length <= 3)
  for (const a of body) assert.ok(!asha.user.skills.includes(a.skill) && a.jobs.every((j) => j.after > j.before))
  assert.equal((await (await s.loginAs('shop')).get('/api/advice')).status, 403)
})

test('password change signs out other devices, and an account can be deleted', async () => {
  const person = { role: 'employer', name: 'New Owner', business: 'New Shop', email: 'new@example.com', password: 'first-password', area: 'Brodipet', lat: 16.3, lng: 80.44 }
  const [phone, laptop] = [s.client(), s.client()]
  await phone.post('/api/signup', person)
  await laptop.post('/api/login', { email: person.email, password: person.password })
  assert.equal((await laptop.put('/api/me/password', { old: 'wrong', password: 'second-password' })).status, 400)
  assert.equal((await laptop.put('/api/me/password', { old: person.password, password: 'second-password' })).status, 200)
  assert.equal((await phone.get('/api/session')).body.user, null)
  assert.equal((await laptop.get('/api/session')).body.user.name, 'New Owner')
  assert.equal((await laptop.delete('/api/me', { password: 'wrong' })).status, 400)
  assert.equal((await laptop.delete('/api/me', { password: 'second-password' })).status, 200)
  assert.equal(s.db.get('SELECT COUNT(*) n FROM users WHERE email = ?', person.email).n, 0)
  const demo = await s.loginAs('seeker')
  assert.equal((await demo.delete('/api/me', { password: 'hirehub-demo' })).status, 403)
})

test('a database from the first version still opens', () => {
  const file = path.join(tmpdir(), `hirehub-old-${process.pid}.db`)
  const old = new DatabaseSync(file)
  old.exec('CREATE TABLE users (id INTEGER PRIMARY KEY, role TEXT); CREATE TABLE jobs (id INTEGER PRIMARY KEY, employer_id INTEGER, open INTEGER, lat REAL, lng REAL)')
  old.close()
  const db = openDb(file)
  assert.deepEqual(db.all('SELECT vector FROM jobs'), [])
  db.close()
  rmSync(file)
})
