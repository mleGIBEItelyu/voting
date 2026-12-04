import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import ElectionHeader from '../components/ElectionHeader'
import ElectionOverview from '../components/ElectionOverview'
import LoadingSpinner from '../components/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import { buildElectionResults } from '../utils/electionResults'
import { exportToExcel } from '../utils/exportExcel'
import layout from '../styles/AdminLayout.module.css'
import page from './AdminPage.module.css'

const styles = { ...layout, ...page }
const REFRESH_MS = 15000

function BallotBox({ ballots, onReset }) {
    return (
        <section className={styles.detailPanel} aria-labelledby="detail-title">
            <header className={styles.detailHeader}>
                <div>
                    <h2 id="detail-title" className={styles.chartTitle}>Ballot box</h2>
                    <p>{ballots.toLocaleString('en-US')} anonymous {ballots === 1 ? 'ballot' : 'ballots'}</p>
                </div>
                <button type="button" onClick={onReset} className={styles.btnDeleteAll} disabled={!ballots}>
                    <i aria-hidden="true" className="fas fa-trash" /> Delete All
                </button>
            </header>
            <p className={styles.empty}>
                <i aria-hidden="true" className="fas fa-user-secret" /> Ballots are stored without NIM, name or time,
                so no one — including admins — can see who voted or how anyone voted.
            </p>
        </section>
    )
}

export default function AdminPage() {
    const { isAdminLoggedIn, signOut, handleAuthError } = useAuth()
    const [tally, setTally] = useState(null)
    const [loadError, setLoadError] = useState('')
    const [notice, setNotice] = useState('')
    const [exporting, setExporting] = useState(false)
    const [showReset, setShowReset] = useState(false)
    const [resetting, setResetting] = useState(false)
    const [resetError, setResetError] = useState('')
    const results = useMemo(() => tally && buildElectionResults(tally), [tally])

    const loadDashboard = useCallback(async () => {
        try {
            setTally(await api('/admin/results'))
            setLoadError('')
        } catch (error) {
            if (!handleAuthError(error)) setLoadError(`Could not load election results: ${error.message}`)
        }
    }, [handleAuthError])

    // Results refresh every 15 seconds and whenever the tab becomes visible again.
    useEffect(() => {
        if (!isAdminLoggedIn) return
        loadDashboard()
        const timer = setInterval(() => document.visibilityState === 'visible' && loadDashboard(), REFRESH_MS)
        const onVisible = () => document.visibilityState === 'visible' && loadDashboard()
        document.addEventListener('visibilitychange', onVisible)
        return () => {
            clearInterval(timer)
            document.removeEventListener('visibilitychange', onVisible)
        }
    }, [isAdminLoggedIn, loadDashboard])

    async function handleExport() {
        setExporting(true)
        setNotice('')
        try {
            await exportToExcel()
            setNotice('Excel report downloaded.')
        } catch (error) {
            if (!handleAuthError(error)) setNotice('Could not export the Excel report: ' + error.message)
        } finally {
            setExporting(false)
        }
    }

    async function handleReset() {
        setResetting(true)
        setResetError('')
        try {
            await api('/admin/ballots', { method: 'DELETE' })
            setShowReset(false)
            setNotice('All ballots were deleted. Registered voters can vote again.')
            await loadDashboard()
        } catch (error) {
            if (!handleAuthError(error)) setResetError('Could not delete ballots: ' + error.message)
        } finally {
            setResetting(false)
        }
    }

    if (!isAdminLoggedIn) return <Navigate to="/login" replace />

    return (
        <main className={styles.monitor}>
            <div className={styles.container}>
                <ElectionHeader label="Election admin">
                    <Link to="/admin/live" className={styles.liveLink}><i aria-hidden="true" className="fas fa-tower-broadcast" /> Live Score</Link>
                    <Link to="/admin/users"><i aria-hidden="true" className="fas fa-user-cog" /> Manage Access</Link>
                    <button type="button" onClick={handleExport} disabled={exporting || !results}>
                        <i aria-hidden="true" className={`fas ${exporting ? 'fa-spinner fa-spin' : 'fa-file-excel'}`} />
                        {exporting ? 'Exporting...' : 'Export'}
                    </button>
                    <button type="button" onClick={signOut}>
                        <i aria-hidden="true" className="fas fa-sign-out-alt" /> Logout
                    </button>
                </ElectionHeader>

                {notice && <p role="status" className={styles.notice}>{notice}</p>}
                {loadError && <p role="alert" className={styles.notice}>{loadError}</p>}
                {results ? (
                    <ElectionOverview results={results}>
                        <BallotBox ballots={results.ballots} onReset={() => { setResetError(''); setShowReset(true) }} />
                    </ElectionOverview>
                ) : !loadError && <LoadingSpinner text="Loading election results..." />}
            </div>

            {showReset && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modalContent} role="dialog" aria-modal="true" aria-labelledby="reset-title">
                        <h3 id="reset-title">Delete all ballots?</h3>
                        <p>This permanently removes the voting results and lets registered voters vote again.</p>
                        {resetError && <p role="alert" className={styles.resetError}>{resetError}</p>}
                        <div className={styles.modalActions}>
                            <button type="button" disabled={resetting} onClick={() => setShowReset(false)}>Cancel</button>
                            <button type="button" onClick={handleReset} className={styles.btnDeleteConfirm} disabled={resetting}>
                                {resetting ? 'Deleting...' : 'Yes, Delete All'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    )
}
