import '../server/env.js'
import { migrate } from '../server/schema.js'

await migrate()
console.log(`Database tables are ready (${process.env.TURSO_DATABASE_URL.replace(/\?.*/, '')}).`)
