import styles from './LoadingSpinner.module.css'

export default function LoadingSpinner({ text = 'Loading...', large = false }) {
    return (
        <div className={styles.loading} role="status">
            <div className={`${styles.spinner} ${large ? styles.spinnerLarge : ''}`}></div>
            <p>{text}</p>
        </div>
    )
}
