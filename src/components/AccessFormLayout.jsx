import { Link } from 'react-router-dom'
import BallotIllustration from './BallotIllustration'
import styles from './AccessFormLayout.module.css'

export default function AccessFormLayout({ children }) {
    return (
        <main className={styles.page}>
            <header className={styles.header}>
                <Link to="/"><img src="/logo.png" alt="GIBEI Telkom University" width="80" height="40" /></Link>
                <Link className={styles.homeLink} to="/"><span aria-hidden="true">←</span> Election home</Link>
            </header>
            <div className={styles.layout}>
                <div className={styles.poster}>
                    <div className={styles.posterHeading}>
                        <p className={styles.kicker}>GIBEI member election</p>
                        <p className={styles.election}>President <em>&amp;</em><br />Vice President</p>
                    </div>
                    <div className={styles.illustration} aria-hidden="true">
                        <BallotIllustration />
                    </div>
                </div>
                <section className={styles.formPanel} aria-labelledby="login-title">
                    <div className={styles.formContent}>
                        <h1 id="login-title">Sign in<span>.</span></h1>
                        <p className={styles.instructions}>Voters: enter your NIM as both your username and your password. Admins use their own account.</p>
                        {children}
                    </div>
                </section>
            </div>
        </main>
    )
}
