import { loadAi } from '../server/ai.js'
import { createApp } from '../server/app.js'
import { openDb } from '../server/db.js'
import { demoEmail, demoPassword, seedDemo } from '../server/demo.js'

/** Starts the real server on a free port with a database in memory. */
export async function startServer({ limits = false, ai = true } = {}) {
  const db = openDb(':memory:')
  await seedDemo(db)
  const { server, io } = await createApp(db, { limits, ai: ai ? await loadAi() : null })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${server.address().port}`

  const client = () => {
    let cookie = ''
    const call = async (method, path, body, headers = {}) => {
      const res = await fetch(url + path, {
        method,
        headers: { ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { cookie }), ...headers },
        body: body && JSON.stringify(body),
      })
      const set = res.headers.getSetCookie()[0]
      if (set) cookie = set.split(';')[0]
      return { status: res.status, body: await res.json() }
    }
    return {
      get: (path) => call('GET', path),
      post: (path, body = {}, headers) => call('POST', path, body, headers),
      put: (path, body = {}) => call('PUT', path, body),
      delete: (path, body) => call('DELETE', path, body),
      pdf: async (bytes) => {
        const res = await fetch(`${url}/api/resume`, { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: bytes })
        return { status: res.status, body: await res.json() }
      },
      cookie: () => cookie,
    }
  }
  const loginAs = async (name) => {
    const c = client()
    const res = await c.post('/api/login', { email: demoEmail(name), password: demoPassword })
    if (res.status !== 200) throw new Error(res.body.error)
    return Object.assign(c, { user: res.body.user })
  }
  const jobId = (title) => db.get('SELECT id FROM jobs WHERE title = ?', title).id
  return { db, url, client, loginAs, jobId, close: () => { io.close(); server.closeAllConnections() } }
}
