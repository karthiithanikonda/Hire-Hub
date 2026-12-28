import path from 'node:path'
import { loadAi } from './ai.js'
import { createApp } from './app.js'
import { openDb } from './db.js'
import { refreshDemoDates, seedDemo } from './demo.js'

const root = path.resolve(import.meta.dirname, '..')
// Only this computer can open the app, unless HOST says otherwise (0.0.0.0 for a hosting service).
const { PORT = 4300, HOST = 'localhost', DATABASE = path.join(root, 'data', 'hirehub.db'), DEMO = '1', SECURE_COOKIES, TRUST_PROXY } = process.env

const db = openDb(DATABASE)
if (DEMO === '1') {
  await seedDemo(db)
  setInterval(() => refreshDemoDates(db), 3600000).unref()
}

const { server } = await createApp(db, { ai: await loadAi(), secure: SECURE_COOKIES === '1', trustProxy: TRUST_PROXY === '1', dist: path.join(root, 'dist') })
server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Close the other program, or set PORT to another number.` : error)
  process.exit(1)
})
server.listen(PORT, HOST, () => console.log(`Hire-Hub is running: http://localhost:${PORT}`))
