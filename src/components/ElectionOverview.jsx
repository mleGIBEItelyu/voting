import { useState } from 'react'
import layout from '../styles/AdminLayout.module.css'
import styles from '../pages/AdminPage.module.css'

function countLabel(count, noun) {
    return `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`
}

function Summary({ results }) {
    const { registered, participated, turnout, ballots, leaders } = results
    const leader = leaders[0]
    const percentage = turnout === null
        ? '—'
        : new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(turnout) + '%'

    return (
        <section aria-labelledby="results-title">
            <header className={layout.overviewTitle}>
                <h1 id="results-title">Election overview</h1>
                <p>President &amp; Vice President Election</p>
            </header>
            <dl className={styles.summary} aria-label="Election summary">
                <div>
                    <dt>Voter turnout</dt>
                    <dd className={styles.metricValue}>{percentage}
                        <span aria-hidden="true" className={styles.turnoutTrack}>
                            <span style={{ width: `${turnout ?? 0}%` }} />
                        </span>
                    </dd>
                    <dd className={styles.metricCaption}>{participated} of {registered} registered voters</dd>
                </div>
                <div>
                    <dt>Ballots received</dt>
                    <dd className={styles.metricValue}>{ballots.toLocaleString('en-US')}</dd>
                    <dd className={styles.metricCaption}>{countLabel(results.ranked.length, 'candidate pair')} on the ballot</dd>
                </div>
                <div>
                    <dt>Top average</dt>
                    <dd className={styles.metricValue}>{leader ? leader.average.toFixed(2) : '—'}{leader && <small> / 10</small>}</dd>
                    <dd className={styles.metricCaption}>
                        {leaders.length > 1 ? `${leaders.length} pairs tied for the lead` : leader?.name ?? 'Awaiting ratings'}
                    </dd>
                </div>
            </dl>
        </section>
    )
}

function CandidateChart({ ranked, leaders }) {
    return (
        <section className={styles.chartPanel} aria-labelledby="ranking-title">
            <header className={styles.chartHeader}>
                <h2 id="ranking-title" className={styles.chartTitle}>Candidate ranking</h2>
                <p>Average score out of 10</p>
            </header>
            {ranked.length === 0 ? <p className={styles.empty}>No candidate pairs have been added.</p> : (
                <>
                    <div className={styles.rankAxis} aria-hidden="true">
                        {[0, 2, 4, 6, 8, 10].map(mark => <span key={mark}>{mark}</span>)}
                    </div>
                    <ol className={styles.ranking}>
                        {ranked.map(candidate => (
                            <li key={candidate.id} className={styles.rankItem}>
                                <div className={styles.rankLabel}>
                                    <span className={styles.pair}><span className={styles.pairNumber}>{candidate.number}</span>{candidate.name}</span>
                                    <strong className={styles.rankValue} aria-label={candidate.average === null ? 'No ratings' : `Average ${candidate.average.toFixed(2)} out of 10`}>
                                        {candidate.average?.toFixed(2) ?? '—'}
                                    </strong>
                                </div>
                                <div aria-hidden="true" className={styles.rankTrack}>
                                    <span className={leaders.includes(candidate) ? styles.leaderBar : styles.rankBar}
                                        style={{ width: `${(candidate.average ?? 0) * 10}%` }} />
                                </div>
                                <p className={styles.rankMeta}>{countLabel(candidate.ratingCount, 'rating')} <span aria-hidden="true">·</span> {countLabel(candidate.total, 'point')}</p>
                            </li>
                        ))}
                    </ol>
                </>
            )}
        </section>
    )
}

function DistributionChart({ results }) {
    const [candidateId, setCandidateId] = useState('')
    const candidate = results.candidatesById.get(candidateId)
    const counts = candidate?.distribution ?? results.distribution
    const total = counts.reduce((sum, count) => sum + count, 0)
    const tickStep = Math.max(1, Math.ceil(Math.max(...counts) / 4))
    const intervals = Math.max(2, Math.ceil(Math.max(...counts) / tickStep))
    const ceiling = intervals * tickStep

    return (
        <section className={`${styles.chartPanel} ${styles.distributionPanel}`} aria-labelledby="distribution-title">
            <header className={styles.chartHeader}>
                <div>
                    <h2 id="distribution-title" className={styles.chartTitle}>Score distribution</h2>
                    <p>Number of ratings at each score</p>
                </div>
                <select className={styles.chartSelect} aria-label="Filter scores by candidate pair"
                    value={candidate ? candidateId : ''} onChange={event => setCandidateId(event.target.value)}>
                    <option value="">All candidate pairs</option>
                    {[...results.candidatesById.values()].map(pair => (
                        <option key={pair.id} value={pair.id}>{pair.number} · {pair.name}</option>
                    ))}
                </select>
            </header>
            <div className={styles.histogram} style={{ '--intervals': intervals }}>
                <div className={styles.histAxis} aria-hidden="true">
                    {Array.from({ length: intervals + 1 }, (_, index) => ceiling - index * tickStep).map(mark => (
                        <span key={mark}>{mark}</span>
                    ))}
                </div>
                <ol className={styles.histPlot} aria-label="Ratings by score">
                    {counts.map((count, index) => (
                        <li key={index} className={styles.histPoint} aria-label={`Score ${index + 1}: ${countLabel(count, 'rating')}`}>
                            {count > 0 && <div className={styles.histBar} aria-hidden="true" style={{ height: `${count / ceiling * 100}%` }}>
                                <span>{count}</span>
                            </div>}
                            <span className={styles.histTick} aria-hidden="true">{index + 1}</span>
                        </li>
                    ))}
                </ol>
            </div>
            <p className={styles.chartCaption} aria-live="polite">{total > 0 ? countLabel(total, 'rating') + ' shown' : 'No ratings for this selection yet.'}</p>
        </section>
    )
}

export default function ElectionOverview({ results, children }) {
    return (
        <>
            <Summary results={results} />
            <div className={styles.dashboardLayout}>
                <CandidateChart ranked={results.ranked} leaders={results.leaders} />
                <DistributionChart results={results} />
                {children}
            </div>
        </>
    )
}
