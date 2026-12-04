// Validation shared by the browser, the API server and the command-line scripts,
// so every entry point accepts exactly the same data.

export const NIM_PATTERN = /^\d{6,20}$/
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/
export const MIN_ADMIN_PASSWORD = 12
export const MAX_PASSWORD = 128

export function cleanText(value) {
    if (typeof value !== 'string' && typeof value !== 'number') return ''
    return String(value)
        .normalize('NFC')
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

export function isValidRating(score) {
    return Number.isInteger(score) && score >= 1 && score <= 10
}

function checkName(value, label, max = 100) {
    const name = cleanText(value)
    if (!name) return { error: `${label} cannot be empty.` }
    if (name.length > max) return { error: `${label} must be ${max} characters or fewer.` }
    return { name }
}

export function validateVoter({ nim, full_name }) {
    const cleanNim = cleanText(nim).replace(/\s/g, '')
    if (!NIM_PATTERN.test(cleanNim)) return { error: 'NIM must be 6 to 20 digits.' }
    const { name, error } = checkName(full_name, 'Full name')
    if (error) return { error }
    return { value: { nim: cleanNim, full_name: name } }
}

export function validateAdmin({ username, full_name, password }, { passwordRequired = true } = {}) {
    const cleanUsername = cleanText(username).toLowerCase()
    if (!USERNAME_PATTERN.test(cleanUsername)) {
        return { error: 'Username must be 3 to 32 characters: lowercase letters, numbers, dot, dash or underscore.' }
    }
    const { name, error } = checkName(full_name, 'Full name')
    if (error) return { error }
    const hasPassword = typeof password === 'string' && password.length > 0
    if (passwordRequired || hasPassword) {
        if (!hasPassword || password.length < MIN_ADMIN_PASSWORD) {
            return { error: `Admin password must be at least ${MIN_ADMIN_PASSWORD} characters.` }
        }
        if (password.length > MAX_PASSWORD) return { error: `Password must be ${MAX_PASSWORD} characters or fewer.` }
    }
    return { value: { username: cleanUsername, full_name: name, password: hasPassword ? password : undefined } }
}

export function validateCandidate({ candidate_number, candidate_name }) {
    const number = cleanText(candidate_number)
    if (!/^[0-9A-Za-z-]{1,10}$/.test(number)) return { error: 'Candidate number must be 1 to 10 letters or digits, e.g. 01.' }
    const { name, error } = checkName(candidate_name, 'Candidate name', 150)
    if (error) return { error }
    return { value: { candidate_number: number, candidate_name: name } }
}

// Finds the NIM and name columns in rows read from a spreadsheet or CSV,
// e.g. a Google Form export with "NIM" and "Nama Lengkap" headers.
export function extractVoterRows(records) {
    if (!Array.isArray(records) || records.length === 0) return { error: 'The file has no data rows.' }
    const headers = Object.keys(records[0])
    const nimKey = headers.find(header => /^\s*nim\s*$/i.test(header))
        ?? headers.find(header => /\bnim\b/i.test(header))
    const nameKey = headers.find(header => /^\s*(nama( lengkap)?|full ?name|name)\s*$/i.test(header))
        ?? headers.find(header => /\b(nama|name)\b/i.test(header))
    if (!nimKey || !nameKey) return { error: 'Could not find the "NIM" and "Nama Lengkap" (or "Name") columns.' }
    return { rows: records.map(record => ({ nim: record[nimKey], full_name: record[nameKey] })) }
}
