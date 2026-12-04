import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { db } from '../db.js'
import { asyncRoute } from '../asyncRoute.js'
import { requireRole } from '../session.js'
import { isValidRating } from '../../shared/validation.js'

const router = Router()
router.use(requireRole('voter'))

export const byNumber = (a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true })

router.get('/', asyncRoute(async (req, res) => {
    if (req.account.hasVoted) return res.json({ hasVoted: true, candidates: [] })
    const { rows } = await db().execute('SELECT id, candidate_number AS number, candidate_name AS name FROM candidates')
    res.json({ hasVoted: false, candidates: rows.map(row => ({ ...row })).sort(byNumber) })
}))

router.post('/', asyncRoute(async (req, res) => {
    const ratings = req.body?.ratings
    if (!ratings || typeof ratings !== 'object' || Array.isArray(ratings)) {
        return res.status(400).json({ error: 'Send a score for every candidate pair.' })
    }

    // One write transaction: either the voter is marked as voted AND the ballot is stored, or nothing happens.
    const tx = await db().transaction('write')
    try {
        const { rows } = await tx.execute('SELECT id FROM candidates')
        const ids = rows.map(row => row.id)
        if (ids.length === 0) return res.status(409).json({ error: 'No candidate pairs are available yet.' })
        if (Object.keys(ratings).length !== ids.length || !ids.every(id => Object.hasOwn(ratings, id))) {
            return res.status(409).json({ error: 'The candidate list has changed. Reload the page and try again.' })
        }
        if (!ids.every(id => isValidRating(ratings[id]))) {
            return res.status(400).json({ error: 'Give every candidate pair a whole number from 1 to 10.' })
        }

        const claimed = await tx.execute({ sql: 'UPDATE voters SET has_voted = 1 WHERE nim = ? AND has_voted = 0', args: [req.account.id] })
        if (claimed.rowsAffected !== 1) return res.status(409).json({ error: 'You have already voted.' })

        // The ballot gets a random ID and no link to the voter.
        const ballotId = randomUUID()
        await tx.batch([
            { sql: 'INSERT INTO ballots (id) VALUES (?)', args: [ballotId] },
            ...ids.map(id => ({ sql: 'INSERT INTO ballot_ratings (ballot_id, candidate_id, rating) VALUES (?, ?, ?)', args: [ballotId, id, ratings[id]] })),
        ])
        await tx.commit()
        res.status(201).json({ pairsRated: ids.length })
    } finally {
        tx.close() // rolls back anything not committed
    }
}))

export default router
