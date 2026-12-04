import { db, now } from './db.js'
import { randomToken, sha256 } from './security.js'

const TTL = { voter: 2 * 60 * 60, admin: 8 * 60 * 60 }

// Over HTTPS the __Host- prefix makes the browser refuse the cookie unless it is
// Secure, host-only and scoped to "/".
const cookieName = req => (req.secure ? '__Host-gibei_session' : 'gibei_session')
const cookieOptions = req => ({ httpOnly: true, secure: req.secure, sameSite: 'strict', path: '/' })

function readToken(req) {
    const header = req.headers.cookie
    if (!header) return null
    const name = cookieName(req)
    for (const part of header.split(';')) {
        const index = part.indexOf('=')
        if (index === -1 || part.slice(0, index).trim() !== name) continue
        const value = part.slice(index + 1).trim()
        return /^[A-Za-z0-9_-]{20,100}$/.test(value) ? value : null
    }
    return null
}

export async function startSession(req, res, role, subject) {
    // Rotate: a fresh token on every sign-in, and the previous one is revoked.
    const previous = readToken(req)
    if (previous) await db().execute({ sql: 'DELETE FROM sessions WHERE token_hash = ?', args: [sha256(previous)] })
    const token = randomToken()
    await db().execute({
        sql: 'INSERT INTO sessions (token_hash, role, subject, expires_at) VALUES (?, ?, ?, ?)',
        args: [sha256(token), role, subject, now() + TTL[role]],
    })
    res.cookie(cookieName(req), token, { ...cookieOptions(req), maxAge: TTL[role] * 1000 })
}

export async function endSession(req, res) {
    const token = readToken(req)
    if (token) await db().execute({ sql: 'DELETE FROM sessions WHERE token_hash = ?', args: [sha256(token)] })
    res.clearCookie(cookieName(req), cookieOptions(req))
}

export async function loadSession(req) {
    const token = readToken(req)
    if (!token) return null
    const tokenHash = sha256(token)
    const { rows } = await db().execute({
        sql: `SELECT s.role, s.subject, v.full_name AS voter_name, v.has_voted, a.full_name AS admin_name
              FROM sessions s
              LEFT JOIN voters v ON s.role = 'voter' AND v.nim = s.subject
              LEFT JOIN administrators a ON s.role = 'admin' AND a.username = s.subject
              WHERE s.token_hash = ? AND s.expires_at > ?`,
        args: [tokenHash, now()],
    })
    const row = rows[0]
    const name = row && (row.role === 'voter' ? row.voter_name : row.admin_name)
    if (name == null) return null // the account was deleted after signing in
    return {
        tokenHash,
        account: row.role === 'voter'
            ? { role: 'voter', id: row.subject, name, hasVoted: row.has_voted === 1 }
            : { role: 'admin', id: row.subject, name },
    }
}

export function requireRole(role) {
    return async (req, res, next) => {
        try {
            const session = await loadSession(req)
            if (!session) return res.status(401).json({ error: 'Your session has ended. Please sign in again.' })
            if (session.account.role !== role) return res.status(403).json({ error: 'Your account cannot open this page.' })
            req.account = session.account
            req.sessionTokenHash = session.tokenHash
            next()
        } catch (error) {
            next(error)
        }
    }
}
