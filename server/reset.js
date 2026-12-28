// Deletes the local database file and fills in fresh demo data.
import { rmSync } from 'node:fs'
import path from 'node:path'
import { openDb } from './db.js'
import { seedDemo } from './demo.js'

const file = process.env.DATABASE ?? path.resolve(import.meta.dirname, '..', 'data', 'hirehub.db')
for (const end of ['', '-wal', '-shm']) rmSync(file + end, { force: true })
const db = openDb(file)
await seedDemo(db)
db.close()
console.log('Demo data is ready.')
