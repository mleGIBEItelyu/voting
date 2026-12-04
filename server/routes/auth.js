import { Router } from 'express'
import { db } from '../db.js'
import { asyncRoute } from '../asyncRoute.js'
import { clearFailures, pruneExpired, recordFailure, secondsLocked } from '../rateLimit.js'
import { getDummyHash, verifyPassword } from '../security.js'
import { endSession, loadSession, startSession } from '../session.js'
import { cleanText, MAX_PASSWORD } from '../../shared/validation.js'

const router = Router()

router.post('/login', asyncRoute(async (req, res) => {
    const username = cleanText(req.body?.username).toLowerCase()
    const password = typeof req.body?.password === 'string' ? req.body.password : ''
    if (!username || !password || username.length > 64 || password.length > MAX_PASSWORD) {
        return res.status(400).json({ error: 'Enter your NIM or username and your password.' })
    }

    const wait = await secondsLocked(req.ip, username)
    if (wait > 0) {
        const minutes = Math.ceil(wait / 60)
        return res.status(429).json({ error: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.` })
    }

    const { rows } = await db().execute({
        sql: `SELECT 'voter' AS role, nim AS id, full_name, password_hash, has_voted FROM voters WHERE nim = ?
              UNION ALL
              SELECT 'admin', username, full_name, password_hash, NULL FROM administrators WHERE username = ?`,
        args: [username, username],
    })
    const account = rows.length === 1 ? rows[0] : null
    const valid = await verifyPassword(password, account?.password_hash ?? await getDummyHash())
    if (!account || !valid) {
        await recordFailure(req.ip, username)
        return res.status(401).json({ error: 'Incorrect NIM/username or password.' })
    }

    await clearFailures(username)
    await startSession(req, res, account.role, account.id)
    await pruneExpired()
    res.json({
        account: account.role === 'voter'
            ? { role: 'voter', id: account.id, name: account.full_name, hasVoted: account.has_voted === 1 }
            : { role: 'admin', id: account.id, name: account.full_name },
    })
}))

router.post('/logout', asyncRoute(async (req, res) => {
    await endSession(req, res)
    res.json({ ok: true })
}))

router.get('/me', asyncRoute(async (req, res) => {
    const session = await loadSession(req)
    res.json({ account: session?.account ?? null })
}))

export default router
