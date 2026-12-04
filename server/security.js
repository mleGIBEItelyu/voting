import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const COST = { N: 16384, r: 8, p: 1 }
const KEY_LENGTH = 64

function derive(password, salt, keyLength, options) {
    return new Promise((resolve, reject) => {
        scrypt(password.normalize('NFKC'), salt, keyLength, { ...options, maxmem: 64 * 1024 * 1024 },
            (error, key) => (error ? reject(error) : resolve(key)))
    })
}

export async function hashPassword(password) {
    const salt = randomBytes(16)
    const key = await derive(password, salt, KEY_LENGTH, COST)
    return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$')
}

export async function verifyPassword(password, stored) {
    const parts = String(stored ?? '').split('$')
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false
    const [, N, r, p, salt, hash] = parts
    const expected = Buffer.from(hash, 'base64')
    const actual = await derive(password, Buffer.from(salt, 'base64'), expected.length, { N: +N, r: +r, p: +p })
    return actual.length === expected.length && timingSafeEqual(actual, expected)
}

// Checked when an account does not exist, so a wrong username takes as long as a wrong password.
let dummyHash
export function getDummyHash() {
    dummyHash ??= hashPassword(randomBytes(16).toString('hex'))
    return dummyHash
}

export const randomToken = () => randomBytes(32).toString('base64url')
export const sha256 = value => createHash('sha256').update(value).digest('hex')
export const generatePassword = () => randomBytes(15).toString('base64url')
