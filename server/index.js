import './env.js'
import app from './app.js'
import { db } from './db.js'

const port = Number(process.env.PORT) || 8787

try {
    await db().execute('SELECT 1 FROM voters LIMIT 1')
} catch (error) {
    console.error(`\nDatabase check failed: ${error.message}`)
    console.error('Check TURSO_DATABASE_URL / TURSO_AUTH_TOKEN in .env, then run: npm run db:migrate\n')
    process.exit(1)
}

app.listen(port, () => console.log(`GIBEI voting API listening on http://localhost:${port}`))
