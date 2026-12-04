import { Link } from 'react-router-dom'
import styles from '../styles/AdminLayout.module.css'

export default function ElectionHeader({ label, children }) {
    return (
        <header className={styles.resultsNav}>
            <div className={styles.resultsBrand}>
                <Link to="/" aria-label="Election home">
                    <img src="/logo.png" alt="" width="78" height="39" />
                </Link>
                <span>{label}</span>
            </div>
            <div className={`${styles.topActions} ${styles.resultsActions}`}>
                {children}
            </div>
        </header>
    )
}
