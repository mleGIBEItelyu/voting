import { createClient } from '@libsql/client'

let client

// One shared client. The Turso token only ever lives on the server.
export function db() {
    if (client) return client
    const url = process.env.TURSO_DATABASE_URL
    if (!url) throw new Error('TURSO_DATABASE_URL is not set. Copy .env.example to .env and fill it in.')
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined })
    return client
}

export const now = () => Math.floor(Date.now() / 1000)

export function isUniqueViolation(error) {
    const text = `${error?.code ?? ''} ${error?.message ?? ''}`
    return /SQLITE_CONSTRAINT|UNIQUE constraint failed/i.test(text)
}
