import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import helmet from 'helmet'
import adminRoutes from './routes/admin.js'
import authRoutes from './routes/auth.js'
import ballotRoutes from './routes/ballot.js'

function trustProxySetting(value = '1') {
    if (/^\d+$/.test(value)) return Number(value)
    if (value === 'true' || value === 'false') return value === 'true'
    return value
}

// Browsers always send Origin on POST/PUT/DELETE. Rejecting other origins, plus
// SameSite=Strict cookies and JSON-only bodies, blocks cross-site request forgery.
function sameOriginOnly(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
    const origin = req.get('origin')
    const allowed = new Set([req.get('host'), ...(process.env.APP_ORIGIN ?? '').split(',').map(o => o.trim()).filter(Boolean).map(o => {
        try { return new URL(o).host } catch { return o }
    })])
    if (origin) {
        let host
        try { host = new URL(origin).host } catch { host = null }
        if (!allowed.has(host)) return res.status(403).json({ error: 'Request blocked: wrong origin.' })
    } else {
        const site = req.get('sec-fetch-site')
        if (site && site !== 'same-origin' && site !== 'none') return res.status(403).json({ error: 'Request blocked: wrong origin.' })
    }
    if (req.method !== 'DELETE' && !req.is('application/json')) return res.status(415).json({ error: 'Requests must be sent as JSON.' })
    next()
}

export function createApp() {
    const app = express()
    app.disable('x-powered-by')
    app.set('trust proxy', trustProxySetting(process.env.TRUST_PROXY))

    app.use(helmet({
        contentSecurityPolicy: {
            useDefaults: false,
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:', 'blob:'],
                fontSrc: ["'self'", 'data:'],
                connectSrc: ["'self'"],
                objectSrc: ["'none'"],
                baseUri: ["'self'"],
                formAction: ["'self'"],
                frameAncestors: ["'none'"],
            },
        },
        referrerPolicy: { policy: 'same-origin' },
        strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true },
    }))

    app.use('/api', (req, res, next) => {
        res.set('Cache-Control', 'no-store')
        next()
    })
    app.use('/api', sameOriginOnly, express.json({ limit: '512kb' }))
    app.use('/api/auth', authRoutes)
    app.use('/api/ballot', ballotRoutes)
    app.use('/api/admin', adminRoutes)
    app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }))

    // Serve the built website when running as one Node server (not on Vercel,
    // which serves dist/ itself).
    const dist = fileURLToPath(new URL('../dist', import.meta.url))
    if (!process.env.VERCEL && fs.existsSync(path.join(dist, 'index.html'))) {
        app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', index: false }))
        app.use(express.static(dist, { index: false, maxAge: '1h' }))
        app.get('*', (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')))
    }

    // eslint-disable-next-line no-unused-vars
    app.use((error, req, res, next) => {
        if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request was not valid JSON.' })
        if (error.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large.' })
        console.error(error)
        res.status(500).json({ error: 'Something went wrong on the server. Please try again.' })
    })

    return app
}

export default createApp()
