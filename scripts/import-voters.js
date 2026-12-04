// Usage: npm run db:import -- <file.csv|file.xlsx> [--dry-run]
import '../server/env.js'
import fs from 'node:fs'
import XLSX from 'xlsx'
import { importVoters } from '../server/voters.js'
import { extractVoterRows } from '../shared/validation.js'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const file = args.find(arg => !arg.startsWith('--'))
if (!file) {
    console.error('Usage: npm run db:import -- <file.csv|file.xlsx> [--dry-run]')
    process.exit(1)
}

// raw: true keeps NIMs as text, so long numbers are never rounded or turned into 1.04E+11.
const workbook = XLSX.read(fs.readFileSync(file), { type: 'buffer', raw: true })
const sheet = workbook.Sheets[workbook.SheetNames[0]]
const { rows, error } = extractVoterRows(XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false }))
if (error) {
    console.error(error)
    process.exit(1)
}

const report = await importVoters(rows, { dryRun })
console.log(`\n${dryRun ? '[DRY RUN] Would add' : 'Added'} ${report.added} voter(s) from ${rows.length} row(s).`)
if (report.skipped.length) {
    console.log(`\nSkipped ${report.skipped.length} row(s):`)
    for (const { line, nim, reason } of report.skipped) console.log(`  line ${line}  ${nim.padEnd(15)}  ${reason}`)
}
if (report.unusual.length) {
    console.log('\nCheck these NIMs — they may be typos (voters must sign in with exactly this NIM):')
    for (const { line, nim, full_name, reason } of report.unusual) console.log(`  line ${line}  ${nim.padEnd(15)}  ${full_name}  (${reason})`)
}
console.log('\nVoters sign in with their NIM as both username and password.')
