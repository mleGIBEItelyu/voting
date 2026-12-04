import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { db, isUniqueViolation } from '../db.js'
import { asyncRoute } from '../asyncRoute.js'
import { hashPassword } from '../security.js'
import { requireRole } from '../session.js'
import { importVoters, initialVoterPassword } from '../voters.js'
import { byNumber } from './ballot.js'
import { validateAdmin, validateCandidate, validateVoter } from '../../shared/validation.js'

const router = Router()
router.use(requireRole('admin'))

const MAX_IMPORT_ROWS = 5000

async function loadTally() {
    const [counts, candidates, tallies] = await db().batch([
        `SELECT (SELECT COUNT(*) FROM voters) AS registered,
                (SELECT COUNT(*) FROM voters WHERE has_voted = 1) AS participated,
                (SELECT COUNT(*) FROM ballots) AS ballots`,
        'SELECT id, candidate_number AS number, candidate_name AS name FROM candidates',
        'SELECT candidate_id, rating, COUNT(*) AS n FROM ballot_ratings GROUP BY candidate_id, rating',
    ], 'read')
    const byId = new Map(candidates.rows.map(row => [row.id, { id: row.id, number: row.number, name: row.name, distribution: Array(10).fill(0) }]))
    for (const { candidate_id, rating, n } of tallies.rows) {
        const candidate = byId.get(candidate_id)
        if (candidate && rating >= 1 && rating <= 10) candidate.distribution[rating - 1] = n
    }
    const { registered, participated, ballots } = counts.rows[0]
    return { registered, participated, ballots, candidates: [...byId.values()].sort(byNumber) }
}

// ---- Results (aggregates only: no ballot can be traced to a voter) ----

router.get('/results', asyncRoute(async (req, res) => {
    res.json(await loadTally())
}))

router.get('/export', asyncRoute(async (req, res) => {
    const tally = await loadTally()
    // Ballots come back ordered by their random ID, i.e. shuffled.
    const { rows } = await db().execute('SELECT ballot_id, candidate_id, rating FROM ballot_ratings ORDER BY ballot_id')
    const ballots = []
    let current
    for (const row of rows) {
        if (current?.id !== row.ballot_id) ballots.push(current = { id: row.ballot_id, ratings: {} })
        current.ratings[row.candidate_id] = row.rating
    }
    res.json({ ...tally, anonymousBallots: ballots.map(({ ratings }) => ({ ratings })) })
}))

router.delete('/ballots', asyncRoute(async (req, res) => {
    await db().batch(['DELETE FROM ballot_ratings', 'DELETE FROM ballots', 'UPDATE voters SET has_voted = 0'], 'write')
    res.json({ ok: true })
}))

// ---- Voters ----
// The list never includes who has voted; only the turnout total is shown.

router.get('/voters', asyncRoute(async (req, res) => {
    const { rows } = await db().execute('SELECT nim, full_name FROM voters ORDER BY nim')
    res.json({ voters: rows.map(row => ({ nim: row.nim, full_name: row.full_name })) })
}))

router.post('/voters', asyncRoute(async (req, res) => {
    const { value, error } = validateVoter(req.body ?? {})
    if (error) return res.status(400).json({ error })
    const { rows } = await db().execute({ sql: 'SELECT 1 FROM administrators WHERE username = ?', args: [value.nim] })
    if (rows.length) return res.status(409).json({ error: 'This NIM is already used as an admin username.' })
    try {
        await db().execute({
            sql: 'INSERT INTO voters (nim, full_name, password_hash) VALUES (?, ?, ?)',
            args: [value.nim, value.full_name, await hashPassword(initialVoterPassword(value.nim))],
        })
    } catch (insertError) {
        if (isUniqueViolation(insertError)) return res.status(409).json({ error: 'This NIM is already registered.' })
        throw insertError
    }
    res.status(201).json({ ok: true })
}))

router.post('/voters/import', asyncRoute(async (req, res) => {
    const rows = req.body?.voters
    if (!Array.isArray(rows) || rows.length === 0) return res.status(400).json({ error: 'The file has no voters to import.' })
    if (rows.length > MAX_IMPORT_ROWS) return res.status(400).json({ error: `Import at most ${MAX_IMPORT_ROWS} rows at a time.` })
    res.json(await importVoters(rows.map(row => ({ nim: row?.nim, full_name: row?.full_name }))))
}))

router.put('/voters/:nim', asyncRoute(async (req, res) => {
    const { value, error } = validateVoter({ nim: req.params.nim, full_name: req.body?.full_name })
    if (error) return res.status(400).json({ error })
    const result = await db().execute({ sql: 'UPDATE voters SET full_name = ? WHERE nim = ?', args: [value.full_name, value.nim] })
    if (result.rowsAffected === 0) return res.status(404).json({ error: 'This voter no longer exists.' })
    res.json({ ok: true })
}))

router.delete('/voters/:nim', asyncRoute(async (req, res) => {
    await db().batch([
        { sql: "DELETE FROM sessions WHERE role = 'voter' AND subject = ?", args: [req.params.nim] },
        { sql: 'DELETE FROM voters WHERE nim = ?', args: [req.params.nim] },
    ], 'write')
    res.json({ ok: true })
}))

router.delete('/voters', asyncRoute(async (req, res) => {
    await db().batch(["DELETE FROM sessions WHERE role = 'voter'", 'DELETE FROM voters'], 'write')
    res.json({ ok: true })
}))

// ---- Administrators ----

router.get('/admins', asyncRoute(async (req, res) => {
    const { rows } = await db().execute('SELECT username, full_name FROM administrators ORDER BY username')
    res.json({ admins: rows.map(row => ({ username: row.username, full_name: row.full_name })) })
}))

router.post('/admins', asyncRoute(async (req, res) => {
    const { value, error } = validateAdmin(req.body ?? {})
    if (error) return res.status(400).json({ error })
    const { rows } = await db().execute({ sql: 'SELECT 1 FROM voters WHERE nim = ?', args: [value.username] })
    if (rows.length) return res.status(409).json({ error: 'This username is already a voter NIM.' })
    try {
        await db().execute({
            sql: 'INSERT INTO administrators (username, full_name, password_hash) VALUES (?, ?, ?)',
            args: [value.username, value.full_name, await hashPassword(value.password)],
        })
    } catch (insertError) {
        if (isUniqueViolation(insertError)) return res.status(409).json({ error: 'This username is already taken.' })
        throw insertError
    }
    res.status(201).json({ ok: true })
}))

router.put('/admins/:username', asyncRoute(async (req, res) => {
    const { value, error } = validateAdmin({ ...req.body, username: req.params.username }, { passwordRequired: false })
    if (error) return res.status(400).json({ error })
    const statements = [{ sql: 'UPDATE administrators SET full_name = ? WHERE username = ?', args: [value.full_name, value.username] }]
    if (value.password) {
        statements.push(
            { sql: 'UPDATE administrators SET password_hash = ? WHERE username = ?', args: [await hashPassword(value.password), value.username] },
            // A new password signs that admin out everywhere else.
            { sql: "DELETE FROM sessions WHERE role = 'admin' AND subject = ? AND token_hash <> ?", args: [value.username, req.sessionTokenHash] },
        )
    }
    const [result] = await db().batch(statements, 'write')
    if (result.rowsAffected === 0) return res.status(404).json({ error: 'This admin no longer exists.' })
    res.json({ ok: true })
}))

router.delete('/admins/:username', asyncRoute(async (req, res) => {
    if (req.params.username === req.account.id) return res.status(400).json({ error: 'You cannot delete your own admin account.' })
    const { rows } = await db().execute('SELECT COUNT(*) AS n FROM administrators')
    if (rows[0].n <= 1) return res.status(400).json({ error: 'At least one admin must remain.' })
    await db().batch([
        { sql: "DELETE FROM sessions WHERE role = 'admin' AND subject = ?", args: [req.params.username] },
        { sql: 'DELETE FROM administrators WHERE username = ?', args: [req.params.username] },
    ], 'write')
    res.json({ ok: true })
}))

// ---- Candidate pairs ----

router.get('/candidates', asyncRoute(async (req, res) => {
    const { rows } = await db().execute('SELECT id, candidate_number AS number, candidate_name AS name FROM candidates')
    res.json({ candidates: rows.map(row => ({ ...row })).sort(byNumber) })
}))

async function saveCandidate(res, id, body, editing) {
    const { value, error } = validateCandidate(body ?? {})
    if (error) return res.status(400).json({ error })
    try {
        const result = editing
            ? await db().execute({ sql: 'UPDATE candidates SET candidate_number = ?, candidate_name = ? WHERE id = ?', args: [value.candidate_number, value.candidate_name, id] })
            : await db().execute({ sql: 'INSERT INTO candidates (id, candidate_number, candidate_name) VALUES (?, ?, ?)', args: [id, value.candidate_number, value.candidate_name] })
        if (result.rowsAffected === 0) return res.status(404).json({ error: 'This candidate pair no longer exists.' })
    } catch (saveError) {
        if (isUniqueViolation(saveError)) return res.status(409).json({ error: 'This candidate number is already in use.' })
        throw saveError
    }
    res.status(editing ? 200 : 201).json({ ok: true })
}

router.post('/candidates', asyncRoute((req, res) => saveCandidate(res, randomUUID(), req.body, false)))
router.put('/candidates/:id', asyncRoute((req, res) => saveCandidate(res, req.params.id, req.body, true)))

router.delete('/candidates/:id', asyncRoute(async (req, res) => {
    await db().execute({ sql: 'DELETE FROM candidates WHERE id = ?', args: [req.params.id] })
    res.json({ ok: true })
}))

router.delete('/candidates', asyncRoute(async (req, res) => {
    await db().execute('DELETE FROM candidates')
    res.json({ ok: true })
}))

export default router
