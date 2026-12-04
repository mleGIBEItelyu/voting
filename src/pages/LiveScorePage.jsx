import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import LoadingSpinner from '../components/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import { buildElectionResults } from '../utils/electionResults'
import styles from './LiveScorePage.module.css'

const POLL_MS = 3000

const formatScore = average => (average === null ? '—' : average.toFixed(2))

// Asks the server for fresh results every few seconds. The next request is only
// scheduled after the previous one finishes, so slow connections never pile up.
function useLiveResults(enabled, handleAuthError) {
    const [results, setResults] = useState(null)
    const [offline, setOffline] = useState(false)

    useEffect(() => {
        if (!enabled) return
        let stopped = false
        let timer

        async function poll() {
            try {
                const data = await api('/admin/results')
                if (stopped) return
                setResults(buildElectionResults(data))
                setOffline(false)
            } catch (error) {
                if (stopped || handleAuthError(error)) return
                setOffline(true)
            }
            if (!stopped) timer = setTimeout(poll, POLL_MS)
        }

        poll()
        return () => {
            stopped = true
            clearTimeout(timer)
        }
    }, [enabled, handleAuthError])

    return { results, offline }
}

// Pairs with the same score share a rank (1, 1, 3). Unrated pairs have none.
function withRanks(ranked) {
    let rank = 0
    return ranked.map((candidate, index) => {
        if (candidate.average === null) return { ...candidate, rank: null }
        if (index === 0 || formatScore(candidate.average) !== formatScore(ranked[index - 1].average)) rank = index + 1
        return { ...candidate, rank }
    })
}

function Ranking({ ranked }) {
    const rows = useRef(new Map())
    const positions = useRef(new Map())

    // Slide rows to their new place when the order changes.
    useLayoutEffect(() => {
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        for (const [id, row] of rows.current) {
            const now = { x: row.offsetLeft, y: row.offsetTop }
            const before = positions.current.get(id)
            if (!still && before && (before.x !== now.x || before.y !== now.y)) {
                row.animate([{ transform: `translate(${before.x - now.x}px, ${before.y - now.y}px)` }, { transform: 'none' }], { duration: 600, easing: 'ease' })
            }
            positions.current.set(id, now)
        }
    })

    // Long lists use two columns on wide screens: ranks run down, then across.
    const split = ranked.length > 6
    const perColumn = split ? Math.ceil(ranked.length / 2) : ranked.length

    return (
        <ol className={split ? `${styles.board} ${styles.split}` : styles.board} style={{ '--rows': perColumn }} aria-label="Candidate pair ranking">
            {withRanks(ranked).map(candidate => (
                <li key={candidate.id} className={candidate.rank === 1 ? styles.leader : undefined}
                    ref={node => { node ? rows.current.set(candidate.id, node) : rows.current.delete(candidate.id) }}>
                    <span className={styles.rank} aria-label={candidate.rank === null ? 'Not ranked yet' : `Rank ${candidate.rank}`}>
                        {candidate.rank ?? '–'}
                    </span>
                    <span className={styles.name}><small>Pair {candidate.number}</small>{candidate.name}</span>
                    <strong className={styles.score}>{formatScore(candidate.average)}</strong>
                    <span className={styles.track} aria-hidden="true">
                        <span style={{ width: `${(candidate.average ?? 0) * 10}%` }} />
                    </span>
                </li>
            ))}
        </ol>
    )
}

function SinglePair({ candidate }) {
    return (
        <div className={styles.solo}>
            <h2>{candidate.name}</h2>
            <p className={styles.soloScore}>{formatScore(candidate.average)}<small>/ 10</small></p>
        </div>
    )
}

function FullscreenButton() {
    const [active, setActive] = useState(Boolean(document.fullscreenElement))

    useEffect(() => {
        const sync = () => setActive(Boolean(document.fullscreenElement))
        document.addEventListener('fullscreenchange', sync)
        return () => document.removeEventListener('fullscreenchange', sync)
    }, [])

    if (!document.fullscreenEnabled) return null
    return (
        <button type="button" onClick={() => (active ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>
            <i aria-hidden="true" className={`fas ${active ? 'fa-compress' : 'fa-expand'}`} /> {active ? 'Exit fullscreen' : 'Fullscreen'}
        </button>
    )
}

export default function LiveScorePage() {
    const { isAdminLoggedIn, handleAuthError } = useAuth()
    const { results, offline } = useLiveResults(isAdminLoggedIn, handleAuthError)

    if (!isAdminLoggedIn) return <Navigate to="/login" replace />

    const pairs = results?.ranked ?? []
    const waiting = pairs.length > 0 && pairs.every(candidate => candidate.average === null)

    return (
        <main className={styles.stage}>
            <header className={styles.bar}>
                <img src="/logo.png" alt="GIBEI Telkom University" width="80" height="40" />
                <div className={styles.actions}>
                    <FullscreenButton />
                    <Link to="/admin/dashboard"><i aria-hidden="true" className="fas fa-arrow-left" /> Dashboard</Link>
                </div>
            </header>

            <div className={styles.title}>
                <p role="status" className={offline ? styles.offline : styles.live}>
                    {offline ? 'Connection lost · reconnecting' : 'Live'}
                </p>
                <h1>President &amp; Vice President Election</h1>
                <p className={styles.caption}>{waiting ? 'Waiting for the first vote' : 'Average score out of 10'}</p>
            </div>

            <div className={styles.content}>
                {!results ? (offline ? <p className={styles.empty}>Cannot reach the server yet.</p> : <LoadingSpinner text="Loading live score..." large />)
                    : pairs.length === 0 ? <p className={styles.empty}>No candidate pairs have been added.</p>
                        : pairs.length === 1 ? <SinglePair candidate={pairs[0]} />
                            : <Ranking ranked={pairs} />}
            </div>
        </main>
    )
}
