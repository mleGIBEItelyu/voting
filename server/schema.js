import { db } from './db.js'

// Ballots are anonymous by design:
// - `ballots` and `ballot_ratings` never store a NIM, name, session or timestamp.
// - WITHOUT ROWID tables are ordered by their random UUID key, so storage order
//   does not reveal the order in which ballots were cast.
// - `voters.has_voted` only records *that* someone voted (to stop double voting),
//   never *when* or *how*.
export const SCHEMA = [
    `CREATE TABLE IF NOT EXISTS voters (
        nim TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        has_voted INTEGER NOT NULL DEFAULT 0 CHECK (has_voted IN (0, 1))
    ) WITHOUT ROWID`,
    `CREATE TABLE IF NOT EXISTS administrators (
        username TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL
    ) WITHOUT ROWID`,
    `CREATE TABLE IF NOT EXISTS candidates (
        id TEXT PRIMARY KEY,
        candidate_number TEXT NOT NULL UNIQUE,
        candidate_name TEXT NOT NULL
    ) WITHOUT ROWID`,
    `CREATE TABLE IF NOT EXISTS ballots (
        id TEXT PRIMARY KEY
    ) WITHOUT ROWID`,
    `CREATE TABLE IF NOT EXISTS ballot_ratings (
        ballot_id TEXT NOT NULL REFERENCES ballots(id) ON DELETE CASCADE,
        candidate_id TEXT NOT NULL,
        rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 10),
        PRIMARY KEY (ballot_id, candidate_id)
    ) WITHOUT ROWID`,
    'CREATE INDEX IF NOT EXISTS ballot_ratings_candidate ON ballot_ratings (candidate_id, rating)',
    `CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        role TEXT NOT NULL CHECK (role IN ('voter', 'admin')),
        subject TEXT NOT NULL,
        expires_at INTEGER NOT NULL
    ) WITHOUT ROWID`,
    'CREATE INDEX IF NOT EXISTS sessions_subject ON sessions (role, subject)',
    `CREATE TABLE IF NOT EXISTS login_attempts (
        key TEXT PRIMARY KEY,
        failures INTEGER NOT NULL,
        first_failure_at INTEGER NOT NULL,
        locked_until INTEGER
    ) WITHOUT ROWID`,
]

export async function migrate() {
    await db().batch(SCHEMA, 'write')
}
