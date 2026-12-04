import { Link } from 'react-router-dom'
import styles from './NotFoundPage.module.css'

export default function NotFoundPage() {
    return (
        <main className={styles.notFoundBody}>
            <div className={styles.message}>
                <h2>404</h2>
                <h1>Page Not Found</h1>
                <p>Return to the election home page to find your ballot.</p>
                <Link to="/" className={styles.btnHome}>Election home</Link>
            </div>
        </main>
    )
}
