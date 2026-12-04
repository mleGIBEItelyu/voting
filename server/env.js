import dotenv from 'dotenv'

// Loads .env for local runs. Hosting platforms inject real environment variables,
// which dotenv never overrides.
dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true })
