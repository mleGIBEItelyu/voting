import { db, now } from './db.js'

const WINDOW = 15 * 60
// 5 wrong passwords lock one account for 15 minutes. The per-IP limit is generous
// because many voters on campus Wi-Fi share one public IP address.
const LIMITS = { user: 5, ip: 60 }

const keys = (ip, username) => ({ user: `user:${username}`, ip: `ip:${ip}` })

export async function secondsLocked(ip, username) {
    const { user, ip: ipKey } = keys(ip, username)
    const { rows } = await db().execute({
        sql: 'SELECT MAX(locked_until) AS until FROM login_attempts WHERE key IN (?, ?) AND locked_until > ?',
        args: [user, ipKey, now()],
    })
    const until = rows[0]?.until
    return until ? until - now() : 0
}

export async function recordFailure(ip, username) {
    const time = now()
    const statement = (key, limit) => ({
        sql: `INSERT INTO login_attempts (key, failures, first_failure_at, locked_until)
              VALUES (:key, 1, :now, CASE WHEN 1 >= :limit THEN :lock END)
              ON CONFLICT (key) DO UPDATE SET
                failures = CASE WHEN first_failure_at <= :windowStart THEN 1 ELSE failures + 1 END,
                first_failure_at = CASE WHEN first_failure_at <= :windowStart THEN :now ELSE first_failure_at END,
                locked_until = CASE
                    WHEN (CASE WHEN first_failure_at <= :windowStart THEN 1 ELSE failures + 1 END) >= :limit THEN :lock
                    ELSE locked_until END`,
        args: { key, now: time, limit, lock: time + WINDOW, windowStart: time - WINDOW },
    })
    const { user, ip: ipKey } = keys(ip, username)
    await db().batch([statement(user, LIMITS.user), statement(ipKey, LIMITS.ip)], 'write')
}

export async function clearFailures(username) {
    await db().execute({ sql: 'DELETE FROM login_attempts WHERE key = ?', args: [keys('', username).user] })
}

export async function pruneExpired() {
    const time = now()
    await db().batch([
        { sql: 'DELETE FROM sessions WHERE expires_at <= ?', args: [time] },
        {
            sql: 'DELETE FROM login_attempts WHERE first_failure_at <= ? AND (locked_until IS NULL OR locked_until <= ?)',
            args: [time - WINDOW, time],
        },
    ], 'write')
}
