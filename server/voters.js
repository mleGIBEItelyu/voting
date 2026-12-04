import { db } from './db.js'
import { hashPassword } from './security.js'
import { validateVoter } from '../shared/validation.js'

// Voters sign in with their NIM as both username and password.
export const initialVoterPassword = nim => nim

async function mapLimit(items, limit, task) {
    const results = new Array(items.length)
    let next = 0
    async function worker() {
        while (next < items.length) {
            const index = next++
            results[index] = await task(items[index])
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
    return results
}

// Adds voters in bulk. Existing NIMs are skipped, never overwritten, so re-importing
// the same file is safe and keeps everyone's "has voted" status.
export async function importVoters(rows, { dryRun = false } = {}) {
    const skipped = []
    const valid = []
    const seen = new Set()

    rows.forEach((row, index) => {
        const line = index + 2 // +1 for the header row, +1 because lines start at 1
        const result = validateVoter(row)
        if (result.error) return skipped.push({ line, nim: String(row.nim ?? '').trim(), reason: result.error })
        if (seen.has(result.value.nim)) {
            return skipped.push({ line, nim: result.value.nim, reason: 'Duplicate NIM in the file (first row kept).' })
        }
        seen.add(result.value.nim)
        valid.push({ ...result.value, line })
    })

    const [voterRows, adminRows] = await db().batch(['SELECT nim FROM voters', 'SELECT username FROM administrators'], 'read')
    const existing = new Set(voterRows.rows.map(row => row.nim))
    const admins = new Set(adminRows.rows.map(row => row.username))

    const toAdd = valid.filter(voter => {
        if (existing.has(voter.nim)) {
            skipped.push({ line: voter.line, nim: voter.nim, reason: 'Already registered.' })
            return false
        }
        if (admins.has(voter.nim)) {
            skipped.push({ line: voter.line, nim: voter.nim, reason: 'Already used as an admin username.' })
            return false
        }
        return true
    })

    // NIMs whose length differs from most others are often typos in the form.
    const lengths = new Map()
    for (const { nim } of valid) lengths.set(nim.length, (lengths.get(nim.length) ?? 0) + 1)
    const usualLength = [...lengths].sort((a, b) => b[1] - a[1])[0]?.[0]
    const unusual = toAdd.filter(voter => voter.nim.length !== usualLength)
        .map(({ line, nim, full_name }) => ({ line, nim, full_name, reason: `NIM has ${nim.length} digits; most have ${usualLength}.` }))

    if (!dryRun && toAdd.length) {
        const hashed = await mapLimit(toAdd, 8, async voter => ({ ...voter, hash: await hashPassword(initialVoterPassword(voter.nim)) }))
        for (let start = 0; start < hashed.length; start += 200) {
            await db().batch(hashed.slice(start, start + 200).map(voter => ({
                sql: 'INSERT INTO voters (nim, full_name, password_hash) VALUES (?, ?, ?)',
                args: [voter.nim, voter.full_name, voter.hash],
            })), 'write')
        }
    }

    skipped.sort((a, b) => a.line - b.line)
    return { added: toAdd.length, skipped, unusual }
}
