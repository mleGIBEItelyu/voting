import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import styles from '../components/AccessFormLayout.module.css'
import AccessFormLayout from '../components/AccessFormLayout'

export default function LoginPage() {
    const { account, signIn } = useAuth()
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [submitting, setSubmitting] = useState(false)

    if (account) {
        return <Navigate to={account.role === 'admin' ? '/admin/dashboard' : '/vote'} replace />
    }

    async function handleSubmit(event) {
        event.preventDefault()
        if (submitting) return
        if (!username.trim() || !password) {
            setError('Enter your NIM and password.')
            return
        }

        setSubmitting(true)
        setError('')
        try {
            await signIn(username.trim(), password)
        } catch (signInError) {
            setError(signInError.message)
            setPassword('')
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <AccessFormLayout>
            <form className={styles.form} onSubmit={handleSubmit}>
                <div className={styles.formGroup}>
                    <label htmlFor="username">NIM</label>
                    <input
                        type="text"
                        id="username"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        inputMode="text"
                        placeholder="Enter your NIM"
                        value={username}
                        onChange={event => { setUsername(event.target.value); setError('') }}
                        required
                    />
                </div>

                <div className={styles.formGroup}>
                    <label htmlFor="password">Password</label>
                    <input
                        type="password"
                        id="password"
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={event => { setPassword(event.target.value); setError('') }}
                        required
                    />
                </div>

                {error && <p role="alert" className={styles.errorMessage}>{error}</p>}
                <button type="submit" className={styles.btnLogin} disabled={submitting}>
                    {submitting ? 'Signing in...' : 'Sign in'} <span aria-hidden="true">→</span>
                </button>
            </form>
        </AccessFormLayout>
    )
}
