import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import LoadingSpinner from '../components/LoadingSpinner'
import { api } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
    const [account, setAccount] = useState(null)
    const [checking, setChecking] = useState(true)

    useEffect(() => {
        let active = true
        api('/auth/me')
            .then(data => active && setAccount(data.account))
            .catch(() => active && setAccount(null))
            .finally(() => active && setChecking(false))
        return () => { active = false }
    }, [])

    const signIn = useCallback(async (username, password) => {
        const data = await api('/auth/login', { method: 'POST', body: { username, password } })
        setAccount(data.account)
        return data.account
    }, [])

    const signOut = useCallback(async () => {
        try {
            await api('/auth/logout', { method: 'POST' })
        } catch {
            // The cookie expires on its own; still leave the page signed out.
        }
        setAccount(null)
    }, [])

    // Call with any API error: a 401 means the session ended, so return to sign-in.
    const handleAuthError = useCallback(error => {
        if (error?.status !== 401) return false
        setAccount(null)
        return true
    }, [])

    const value = useMemo(() => ({
        account,
        isMemberLoggedIn: account?.role === 'voter',
        isAdminLoggedIn: account?.role === 'admin',
        signIn,
        signOut,
        handleAuthError,
    }), [account, signIn, signOut, handleAuthError])

    if (checking) return <LoadingSpinner text="Checking your session..." large />
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
    const context = useContext(AuthContext)
    if (!context) throw new Error('useAuth must be used within an AuthProvider')
    return context
}
