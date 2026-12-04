import { Link } from 'react-router-dom'
import BallotIllustration from '../components/BallotIllustration'
import styles from './LandingPage.module.css'

const steps = [
    ['Sign in', 'Enter your NIM as both username and password.'],
    ['Rate the candidates', 'Give each candidate pair a score from 1 to 10.'],
    ['Submit your vote', 'Your ballot is anonymous: it is never linked to your NIM. Check your scores first, because your vote is final.'],
]

export default function LandingPage() {
    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <img src="/logo.png" alt="GIBEI Telkom University" width="80" height="40" />
                <nav aria-label="Election navigation">
                    <a href="#guide" className={styles.guideLink}>Voting guide</a>
                    <Link to="/login">Sign in <span aria-hidden="true">↗</span></Link>
                </nav>
            </header>
            <main>
                <section className={styles.hero}>
                    <div className={styles.intro}>
                        <p className={styles.kicker}>GIBEI member election</p>
                        <h1>President <em>&amp;</em><br />Vice President<span>.</span></h1>
                        <p className={styles.lead}>Rate the candidate pairs for GIBEI’s next leadership at Telkom University.</p>
                        <Link className={styles.vote} to="/login">Start voting <span aria-hidden="true">→</span></Link>
                    </div>
                    <div className={styles.poster} aria-hidden="true">
                        <div className={styles.rings} />
                        <BallotIllustration />
                    </div>
                </section>
                <section id="guide" className={styles.guide}>
                    <h2>Voting guide</h2>
                    <ol>{steps.map(([title, copy], i) => <li key={title}>
                        <span className={styles.step} aria-hidden="true">0{i + 1}</span>
                        <div><h3>{title}</h3><p>{copy}</p></div>
                    </li>)}</ol>
                </section>
            </main>
            <footer className={styles.footer}>GIBEI <span>Telkom University</span></footer>
        </div>
    )
}
