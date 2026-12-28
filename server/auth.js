import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const cookieName = 'hirehub'
const maxAge = 14 * 86400000
const sha = (token) => createHash('sha256').update(token).digest('hex')

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${(await derive(password, salt, 32)).toString('hex')}`
}

export async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(await derive(password, salt, 32), Buffer.from(hash, 'hex'))
}

const readCookie = (header = '') =>
  header.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1)

export function createSessions(db, { secure = false } = {}) {
  const options = { httpOnly: true, sameSite: 'lax', secure, path: '/' }
  return {
    start(res, userId) {
      const token = randomBytes(32).toString('base64url')
      const now = Date.now()
      db.run('DELETE FROM sessions WHERE expires_at < ?', new Date(now).toISOString())
      // Only a hash is stored, so a copied database file does not let anyone in.
      db.run('INSERT INTO sessions VALUES (?, ?, ?)', sha(token), userId, new Date(now + maxAge).toISOString())
      res.cookie(cookieName, token, { ...options, maxAge })
    },
    end(req, res) {
      const token = readCookie(req.headers.cookie)
      if (token) db.run('DELETE FROM sessions WHERE hash = ?', sha(token))
      res.clearCookie(cookieName, options)
    },
    /** The signed-in user of a request or of a socket handshake, or null. */
    user(headers) {
      const token = readCookie(headers.cookie)
      if (!token) return null
      const row = db.get(
        'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires_at > ?',
        sha(token), new Date().toISOString(),
      )
      return row ? { ...row, skills: JSON.parse(row.skills), types: JSON.parse(row.types) } : null
    },
  }
}

/** Requests that change something must come from our own pages. */
export function sameOrigin(headers) {
  if (!headers.origin) return true
  try {
    return new URL(headers.origin).host === headers.host
  } catch {
    return false
  }
}
