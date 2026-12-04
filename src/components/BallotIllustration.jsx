import styles from '../pages/LandingPage.module.css'

export default function BallotIllustration() {
    return (
        <div className={styles.drawing} aria-hidden="true">
            <div className={styles.boxTop} />
            <div className={styles.slot} />
            <div className={styles.sheet}><small>GIBEI</small><b>Ballot</b><span>✓</span></div>
            <div className={styles.boxFront}>GIBEI</div>
            <div className={styles.boxSide} />
        </div>
    )
}
