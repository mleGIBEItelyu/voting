import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { api } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { extractVoterRows, MIN_ADMIN_PASSWORD } from '../../shared/validation'
import ElectionHeader from '../components/ElectionHeader'
import LoadingSpinner from '../components/LoadingSpinner'
import layout from '../styles/AdminLayout.module.css'
import page from './UserManagementPage.module.css'

const styles = { ...layout, ...page }

const CATEGORIES = {
    voters: {
        label: 'Voters', title: 'Registered voters', noun: 'Voter', path: '/admin/voters',
        idLabel: 'NIM', nameLabel: 'Full name',
        load: data => data.voters.map(v => ({ id: v.nim, name: v.full_name })),
        body: form => ({ nim: form.id, full_name: form.name }),
    },
    admins: {
        label: 'Admins', title: 'Administrators', noun: 'Admin', path: '/admin/admins',
        idLabel: 'Username', nameLabel: 'Full name',
        load: data => data.admins.map(a => ({ id: a.username, name: a.full_name })),
        body: form => ({ username: form.id, full_name: form.name, password: form.password }),
    },
    candidates: {
        label: 'Candidates', title: 'Candidate pairs', noun: 'Candidate', path: '/admin/candidates',
        idLabel: 'Pair number', nameLabel: 'Candidate pair',
        load: data => data.candidates.map(c => ({ id: c.id, name: c.name, number: c.number })),
        body: form => ({ candidate_number: form.number, candidate_name: form.name }),
    },
}

const emptyForm = { id: '', name: '', number: '', password: '' }

async function readVoterFile(file) {
    const XLSX = await import('xlsx')
    // raw: true keeps NIMs as text so long numbers are never rounded.
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true })
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    return extractVoterRows(XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false }))
}

function ImportReport({ report }) {
    return (
        <div className={styles.importReport}>
            <p><strong>{report.added}</strong> {report.added === 1 ? 'voter was' : 'voters were'} added. They sign in with their NIM as username and password.</p>
            {report.skipped.length > 0 && <>
                <h4>Skipped ({report.skipped.length})</h4>
                <ul>{report.skipped.map(item => <li key={`s${item.line}`}>Line {item.line} · <code>{item.nim || '—'}</code> · {item.reason}</li>)}</ul>
            </>}
            {report.unusual.length > 0 && <>
                <h4>Check these NIMs</h4>
                <p className={styles.hint}>Their length differs from the others, which often means a typo. If one is wrong, delete it and add the correct NIM.</p>
                <ul>{report.unusual.map(item => <li key={`u${item.line}`}><code>{item.nim}</code> · {item.full_name}</li>)}</ul>
            </>}
        </div>
    )
}

export default function UserManagementPage() {
    const { account, isAdminLoggedIn, handleAuthError } = useAuth()
    const fileInput = useRef(null)

    const [activeTab, setActiveTab] = useState('voters')
    const [records, setRecords] = useState({ voters: [], admins: [], candidates: [] })
    const [loading, setLoading] = useState(true)
    const [actionLoading, setActionLoading] = useState(false)
    const [errorMsg, setErrorMsg] = useState('')
    const [query, setQuery] = useState('')

    const [modal, setModal] = useState(null) // 'add' | 'edit' | 'delete' | 'deleteAll' | 'importPreview' | 'importResult'
    const [formData, setFormData] = useState(emptyForm)
    const [importData, setImportData] = useState(null)

    const category = CATEGORIES[activeTab]

    const fetchData = useCallback(async () => {
        try {
            const entries = await Promise.all(Object.entries(CATEGORIES).map(async ([key, item]) => [key, item.load(await api(item.path))]))
            setRecords(Object.fromEntries(entries))
            setErrorMsg('')
        } catch (error) {
            if (!handleAuthError(error)) setErrorMsg(`Could not load records: ${error.message}`)
        } finally {
            setLoading(false)
        }
    }, [handleAuthError])

    useEffect(() => {
        if (isAdminLoggedIn) fetchData()
    }, [isAdminLoggedIn, fetchData])

    if (!isAdminLoggedIn) return <Navigate to="/login" replace />

    function openModal(mode, item = emptyForm) {
        setFormData({ ...emptyForm, ...item, password: '' })
        setErrorMsg('')
        setModal(mode)
    }

    const closeModal = () => {
        setModal(null)
        setImportData(null)
        setErrorMsg('')
    }

    async function runAction(action) {
        setActionLoading(true)
        setErrorMsg('')
        try {
            await action()
            await fetchData()
            return true
        } catch (error) {
            if (!handleAuthError(error)) setErrorMsg(error.message)
            return false
        } finally {
            setActionLoading(false)
        }
    }

    async function handleSubmitForm(event) {
        event.preventDefault()
        const editing = modal === 'edit'
        const body = category.body(formData)
        if (activeTab === 'admins' && editing && !formData.password) delete body.password
        const path = editing ? `${category.path}/${encodeURIComponent(formData.id)}` : category.path
        if (await runAction(() => api(path, { method: editing ? 'PUT' : 'POST', body }))) closeModal()
    }

    async function executeDelete() {
        if (await runAction(() => api(`${category.path}/${encodeURIComponent(formData.id)}`, { method: 'DELETE' }))) closeModal()
    }

    async function executeDeleteAll() {
        if (await runAction(() => api(category.path, { method: 'DELETE' }))) closeModal()
    }

    async function handleFileChosen(event) {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setErrorMsg('')
        try {
            const { rows, error } = await readVoterFile(file)
            if (error) return setErrorMsg(`${file.name}: ${error}`)
            setImportData({ fileName: file.name, rows })
            setModal('importPreview')
        } catch {
            setErrorMsg(`${file.name}: this file could not be read. Use a .csv or .xlsx file.`)
        }
    }

    async function executeImport() {
        let report
        const ok = await runAction(async () => {
            report = await api('/admin/voters/import', { method: 'POST', body: { voters: importData.rows } })
        })
        if (ok) {
            setImportData(data => ({ ...data, report }))
            setModal('importResult')
        }
    }

    const search = query.trim().toLowerCase()
    const visible = records[activeTab].filter(item => !search
        || item.name.toLowerCase().includes(search)
        || String(item.number ?? item.id).toLowerCase().includes(search))

    const renderTable = () => {
        if (loading) return <LoadingSpinner text="Loading list..." />
        if (records[activeTab].length === 0) return <div className={styles.emptyState}>No records in this category yet.</div>
        if (visible.length === 0) return <div className={styles.emptyState}>No records match “{query.trim()}”.</div>

        return (
            <div className={styles.tableContainer} role="region" aria-label={category.title} tabIndex={0}>
                <table className={styles.dataTable}>
                    <thead>
                        <tr>
                            <th className={styles.colId}>{category.idLabel}</th>
                            <th className={styles.colName}>{category.nameLabel}</th>
                            <th className={styles.colAction}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visible.map(item => (
                            <tr key={item.id}>
                                <td className={styles.recordId}>{activeTab === 'candidates' ? item.number : item.id}</td>
                                <td>{item.name}</td>
                                <td>
                                    <div className={styles.actionsCell}>
                                        <button type="button" aria-label={`Edit ${item.name}`} onClick={() => openModal('edit', item)}>
                                            <i aria-hidden="true" className="fas fa-edit"></i><span>Edit</span>
                                        </button>
                                        {!(activeTab === 'admins' && item.id === account.id) && (
                                            <button type="button" aria-label={`Delete ${item.name}`} onClick={() => openModal('delete', item)} className={styles.btnDelete}>
                                                <i aria-hidden="true" className="fas fa-trash"></i><span>Delete</span>
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        )
    }

    const modalTitle = {
        add: `Add ${category.noun.toLowerCase()}`,
        edit: `Edit ${category.noun.toLowerCase()}`,
        delete: `Delete ${category.noun.toLowerCase()}`,
        deleteAll: `Delete all ${category.label.toLowerCase()}`,
        importPreview: 'Import voters',
        importResult: 'Import finished',
    }[modal]

    return (
        <main className={styles.monitor}>
            <div className={styles.container}>
                <ElectionHeader label="Election admin">
                    <Link to="/admin/dashboard">
                        <i aria-hidden="true" className="fas fa-arrow-left" /> Back to Dashboard
                    </Link>
                </ElectionHeader>

                <header className={styles.overviewTitle}>
                    <h1>Manage access</h1>
                    <p>Voter accounts, administrators and candidate pairs</p>
                </header>
                <div className={styles.tabs} role="group" aria-label="Record categories">
                    {Object.entries(CATEGORIES).map(([key, item]) => (
                        <button key={key} type="button" aria-pressed={activeTab === key}
                            onClick={() => { setActiveTab(key); setQuery('') }}>
                            {item.label} <span>{records[key].length}</span>
                        </button>
                    ))}
                </div>

                {errorMsg && !modal && (
                    <div role="alert" className={styles.errorBar}>
                        <i aria-hidden="true" className="fas fa-exclamation-circle"></i> {errorMsg}
                    </div>
                )}

                <div className={styles.contentCard}>
                    <div className={styles.sectionHeader}>
                        <h2 className={styles.sectionTitle}>{category.title}</h2>
                        <div className={styles.sectionHeaderActions}>
                            {activeTab !== 'admins' && (
                                <button type="button" onClick={() => openModal('deleteAll')} disabled={!records[activeTab].length} className={styles.btnDeleteAll}>
                                    <i aria-hidden="true" className="fas fa-trash-alt"></i> Delete All
                                </button>
                            )}
                            {activeTab === 'voters' && <>
                                <input ref={fileInput} type="file" hidden onChange={handleFileChosen}
                                    accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
                                <button type="button" onClick={() => fileInput.current?.click()}>
                                    <i aria-hidden="true" className="fas fa-file-import"></i> Import CSV / Excel
                                </button>
                            </>}
                            <button type="button" onClick={() => openModal('add')} className={styles.btnAdd}>
                                <i aria-hidden="true" className="fas fa-plus"></i> Add {category.noun}
                            </button>
                        </div>
                    </div>
                    {records[activeTab].length > 8 && (
                        <div className={styles.searchBar}>
                            <i aria-hidden="true" className="fas fa-search" />
                            <input type="search" value={query} onChange={event => setQuery(event.target.value)}
                                placeholder={`Search by ${activeTab === 'voters' ? 'NIM' : category.idLabel.toLowerCase()} or name`}
                                aria-label={`Search ${category.label.toLowerCase()}`} />
                            {search && <span>{visible.length} of {records[activeTab].length}</span>}
                        </div>
                    )}

                    {renderTable()}
                </div>
            </div>

            {modal && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modalContent} role="dialog" aria-modal="true" aria-labelledby="management-dialog-title">
                        <h3 id="management-dialog-title">{modalTitle}</h3>
                        {errorMsg && <p role="alert" className={styles.errorBar}>{errorMsg}</p>}

                        {modal === 'delete' ? (
                            <div>
                                <p className={styles.modalText}>
                                    Delete <strong>{formData.name}</strong>? This cannot be undone.
                                    {activeTab === 'voters' && ' If this voter already voted, the anonymous ballot stays counted.'}
                                </p>
                                <div className={styles.modalActions}>
                                    <button type="button" onClick={closeModal} className={styles.btnCancel}>Cancel</button>
                                    <button type="button" onClick={executeDelete} className={styles.btnDeleteConfirm} disabled={actionLoading}>
                                        {actionLoading ? 'Deleting...' : 'Yes, Delete'}
                                    </button>
                                </div>
                            </div>
                        ) : modal === 'deleteAll' ? (
                            <div>
                                <p className={styles.modalText}>This permanently deletes all {records[activeTab].length} {category.label.toLowerCase()} from this election.</p>
                                <div className={styles.modalActions}>
                                    <button type="button" onClick={closeModal} className={styles.btnCancel}>Cancel</button>
                                    <button type="button" onClick={executeDeleteAll} className={styles.btnDeleteConfirm} disabled={actionLoading}>
                                        {actionLoading ? 'Deleting...' : 'Yes, Delete All'}
                                    </button>
                                </div>
                            </div>
                        ) : modal === 'importPreview' ? (
                            <div>
                                <p className={styles.modalText}>
                                    <strong>{importData.rows.length}</strong> rows found in <strong>{importData.fileName}</strong>.
                                    New NIMs will be added with their NIM as password. NIMs already registered are skipped, so importing the same file twice is safe.
                                </p>
                                <div className={styles.modalActions}>
                                    <button type="button" onClick={closeModal} className={styles.btnCancel}>Cancel</button>
                                    <button type="button" onClick={executeImport} className={styles.btnSave} disabled={actionLoading}>
                                        {actionLoading ? 'Importing...' : 'Import voters'}
                                    </button>
                                </div>
                            </div>
                        ) : modal === 'importResult' ? (
                            <div>
                                <ImportReport report={importData.report} />
                                <div className={styles.modalActions}>
                                    <button type="button" onClick={closeModal} className={styles.btnSave}>Done</button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmitForm}>
                                {activeTab === 'candidates' ? (
                                    <>
                                        <div className={styles.formGroup}>
                                            <label htmlFor="candidate-number">Candidate number (No. Urut)</label>
                                            <input id="candidate-number" type="text" value={formData.number}
                                                onChange={e => setFormData({ ...formData, number: e.target.value })}
                                                placeholder="e.g. 01" maxLength={10} required />
                                        </div>
                                        <div className={styles.formGroup}>
                                            <label htmlFor="candidate-name">Candidate pair</label>
                                            <input id="candidate-name" type="text" value={formData.name}
                                                onChange={e => setFormData({ ...formData, name: e.target.value })}
                                                placeholder="President & Vice President names" maxLength={150} required />
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div className={styles.formGroup}>
                                            <label htmlFor="account-id">{category.idLabel}</label>
                                            <input id="account-id" type="text" value={formData.id}
                                                onChange={e => setFormData({ ...formData, id: e.target.value })}
                                                placeholder={activeTab === 'voters' ? 'e.g. 123456789012' : 'e.g. admin.gibei'}
                                                inputMode={activeTab === 'voters' ? 'numeric' : 'text'}
                                                autoCapitalize="none" spellCheck={false}
                                                disabled={modal === 'edit'} required />
                                            {activeTab === 'voters' && modal === 'add' && <p className={styles.hint}>The voter signs in with this NIM as username and password.</p>}
                                        </div>
                                        <div className={styles.formGroup}>
                                            <label htmlFor="account-name">Full name</label>
                                            <input id="account-name" type="text" value={formData.name}
                                                onChange={e => setFormData({ ...formData, name: e.target.value })}
                                                placeholder="Full name" maxLength={100} required />
                                        </div>
                                        {activeTab === 'admins' && (
                                            <div className={styles.formGroup}>
                                                <label htmlFor="account-password">{modal === 'edit' ? 'New password (optional)' : 'Password'}</label>
                                                <input id="account-password" type="password" value={formData.password}
                                                    onChange={e => setFormData({ ...formData, password: e.target.value })}
                                                    autoComplete="new-password" minLength={MIN_ADMIN_PASSWORD} maxLength={128}
                                                    required={modal === 'add'} />
                                                <p className={styles.hint}>
                                                    At least {MIN_ADMIN_PASSWORD} characters.{modal === 'edit' && ' Leave empty to keep the current password. A new password signs this admin out on other devices.'}
                                                </p>
                                            </div>
                                        )}
                                    </>
                                )}

                                <div className={styles.modalActions}>
                                    <button type="button" onClick={closeModal} className={styles.btnCancel}>Cancel</button>
                                    <button type="submit" className={styles.btnSave} disabled={actionLoading}>
                                        {actionLoading ? 'Saving...' : 'Save'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </main>
    )
}
