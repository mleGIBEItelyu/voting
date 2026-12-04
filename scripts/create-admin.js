// Usage: npm run admin:create -- --username <name> --name "<Full Name>" [--password <pw>]
// Creates an admin, or resets the password if the username already exists.
// Without --password a strong random password is generated and printed once.
import '../server/env.js'
import { db } from '../server/db.js'
import { generatePassword, hashPassword } from '../server/security.js'
import { validateAdmin } from '../shared/validation.js'

function option(name) {
    const index = process.argv.indexOf(`--${name}`)
    return index === -1 ? undefined : process.argv[index + 1]
}

const generated = !option('password')
const password = option('password') ?? generatePassword()
const { value, error } = validateAdmin({ username: option('username'), full_name: option('name') ?? option('username'), password })
if (error) {
    console.error(error)
    console.error('Usage: npm run admin:create -- --username <name> --name "<Full Name>" [--password <pw>]')
    process.exit(1)
}

const voter = await db().execute({ sql: 'SELECT 1 FROM voters WHERE nim = ?', args: [value.username] })
if (voter.rows.length) {
    console.error('This username is already a voter NIM. Choose another username.')
    process.exit(1)
}

const hash = await hashPassword(value.password)
const existing = await db().execute({ sql: 'SELECT 1 FROM administrators WHERE username = ?', args: [value.username] })
await db().batch([
    {
        sql: `INSERT INTO administrators (username, full_name, password_hash) VALUES (?, ?, ?)
              ON CONFLICT (username) DO UPDATE SET full_name = excluded.full_name, password_hash = excluded.password_hash`,
        args: [value.username, value.full_name, hash],
    },
    { sql: "DELETE FROM sessions WHERE role = 'admin' AND subject = ?", args: [value.username] },
], 'write')

console.log(`\n${existing.rows.length ? 'Reset password for' : 'Created'} admin "${value.username}" (${value.full_name}).`)
if (generated) {
    console.log(`\n  Password: ${value.password}\n`)
    console.log('Store it in a password manager now — it is not saved anywhere in readable form.')
}
