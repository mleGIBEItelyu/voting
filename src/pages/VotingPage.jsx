import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { isValidRating } from '../../shared/validation'

import ElectionHeader from '../components/ElectionHeader'
import layout from '../styles/AdminLayout.module.css'
import LoadingSpinner from '../components/LoadingSpinner'
import styles from './VotingPage.module.css'

export default function VotingPage() {
    const navigate = useNavigate()
    const { account, isMemberLoggedIn, signOut, handleAuthError } = useAuth()

    const [candidates, setCandidates] = useState([])
    const [ratings, setRatings] = useState({})
    const [errors, setErrors] = useState({})
    const [receipt, setReceipt] = useState(null)
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [ballotError, setBallotError] = useState('')
    const [submitError, setSubmitError] = useState('')

    async function loadBallot() {
        setLoading(true)
        setBallotError('')
        try {
            const data = await api('/ballot')
            setCandidates(data.candidates)
            setReceipt(data.hasVoted ? {} : null)
        } catch (error) {
            if (!handleAuthError(error)) setBallotError(error.message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        if (isMemberLoggedIn) loadBallot()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isMemberLoggedIn])

    if (!isMemberLoggedIn) return <Navigate to="/login" replace />

    function handleRatingChange(id, value) {
        setRatings(prev => ({ ...prev, [id]: value }))
        setErrors(prev => ({ ...prev, [id]: '' }))
        setSubmitError('')
    }

    async function handleSubmit(event) {
        event.preventDefault()
        if (submitting || receipt || candidates.length === 0) return

        const scores = Object.fromEntries(candidates.map(({ id }) => [id, Number(ratings[id])]))
        const invalid = Object.entries(scores).filter(([, score]) => !isValidRating(score))
        setErrors(Object.fromEntries(invalid.map(([id]) => [id, 'Enter a whole number from 1 to 10.'])))
        if (invalid.length > 0) return

        setSubmitting(true)
        setSubmitError('')
        try {
            const result = await api('/ballot', { method: 'POST', body: { ratings: scores } })
            setReceipt({ pairsRated: result.pairsRated, submittedAt: new Date() })
            setRatings({})
        } catch (error) {
            if (handleAuthError(error)) return
            if (error.status === 409 && /already voted/i.test(error.message)) {
                setReceipt({})
                return
            }
            setSubmitError(error.message)
            if (error.status === 409) loadBallot()
        } finally {
            setSubmitting(false)
        }
    }

    async function handleLogout() {
        await signOut()
        navigate('/')
    }

    const ratedCount = candidates.filter(({ id }) => isValidRating(Number(ratings[id]))).length

    return (
        <main className={layout.monitor}>
            <div className={layout.container}>
                <ElectionHeader label="Member ballot">
                    <span className={styles.member}>{account.name} <small>{account.id}</small></span>
                    <button type="button" onClick={handleLogout}>
                        <i aria-hidden="true" className="fas fa-sign-out-alt" /> Logout
                    </button>
                </ElectionHeader>

                <header className={layout.overviewTitle}>
                    <h1>President &amp; VP Election</h1>
                </header>
                {loading ? <LoadingSpinner text="Loading your ballot..." large /> : ballotError ? (
                    <p role="alert" className={styles.message}>{ballotError}</p>
                ) : receipt ? (
                    <section className={styles.panel} aria-labelledby="receipt-title">
                        <div className={styles.receiptHeader}>
                            <span className={styles.check} aria-hidden="true"><i className="fas fa-check" /></span>
                            <div role="status">
                                <h2 id="receipt-title">Ballot submitted</h2>
                                <p>Your vote has been recorded. Thank you for participating.</p>
                            </div>
                            <button type="button" className={styles.home} onClick={handleLogout}>Sign out</button>
                        </div>
                        <dl className={styles.receiptDetails}>
                            {receipt.submittedAt && <div>
                                <dt>Submitted</dt>
                                <dd><time dateTime={receipt.submittedAt.toISOString()}>
                                    {new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(receipt.submittedAt)}
                                </time></dd>
                            </div>}
                            {receipt.pairsRated && <div>
                                <dt>Pairs rated</dt>
                                <dd>{receipt.pairsRated}</dd>
                            </div>}
                            <div>
                                <dt>Privacy</dt>
                                <dd>Your ballot is stored anonymously and is not linked to your NIM.</dd>
                            </div>
                        </dl>
                    </section>
                ) : candidates.length === 0 ? (
                    <p className={styles.message}>No candidate pairs are available yet.</p>
                ) : (
                    <form className={styles.panel} onSubmit={handleSubmit} noValidate>
                        <header className={styles.formHeader}>
                            <div>
                                <h2>Rate each candidate pair</h2>
                                <p>Score each pair from 1 (dissatisfied) to 10 (very satisfied).</p>
                            </div>
                            <div className={styles.progress}>
                                <span>{ratedCount} / {candidates.length} pairs rated</span>
                                <progress aria-label="Candidate pairs rated" value={ratedCount} max={candidates.length} />
                            </div>
                        </header>

                        {candidates.map(candidate => (
                            <div className={styles.candidate} key={candidate.id}>
                                <span className={styles.number} aria-label={`Pair ${candidate.number}`}>{candidate.number}</span>
                                <label className={styles.name} htmlFor={`rating-${candidate.id}`}>{candidate.name}</label>
                                <div className={styles.score}>
                                    <input id={`rating-${candidate.id}`} aria-label={`Rating for ${candidate.name}`}
                                        type="number" inputMode="numeric" min="1" max="10" step="1" required
                                        placeholder="1–10" value={ratings[candidate.id] ?? ''}
                                        aria-invalid={Boolean(errors[candidate.id])}
                                        aria-describedby={errors[candidate.id] ? `error-${candidate.id}` : undefined}
                                        onChange={event => handleRatingChange(candidate.id, event.target.value)} />
                                    <span aria-hidden="true">/ 10</span>
                                </div>
                                {errors[candidate.id] && <p className={styles.fieldError} id={`error-${candidate.id}`} role="alert">{errors[candidate.id]}</p>}
                            </div>
                        ))}

                        <footer className={styles.formFooter}>
                            {submitError && <p role="alert" className={styles.submitError}>{submitError}</p>}
                            <p>Your scores are final once submitted. Your ballot is anonymous.</p>
                            <button type="submit" className={layout.btnSave} disabled={submitting}>
                                {submitting ? 'Saving vote...' : 'Submit My Vote'}
                            </button>
                        </footer>
                    </form>
                )}
            </div>
        </main>
    )
}
