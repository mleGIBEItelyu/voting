export class ApiError extends Error {
    constructor(message, status) {
        super(message)
        this.status = status
    }
}

// The only way the website talks to data. The database token stays on the server;
// the browser just holds an HttpOnly session cookie it cannot read.
export async function api(path, { method = 'GET', body } = {}) {
    const sendsBody = method === 'POST' || method === 'PUT'
    let response
    try {
        response = await fetch(`/api${path}`, {
            method,
            credentials: 'same-origin',
            headers: sendsBody ? { 'Content-Type': 'application/json' } : undefined,
            body: sendsBody ? JSON.stringify(body ?? {}) : undefined,
        })
    } catch {
        throw new ApiError('Cannot reach the server. Check your connection and try again.', 0)
    }
    let data = null
    try {
        data = await response.json()
    } catch {
        // Non-JSON responses fall through to the generic message below.
    }
    if (!response.ok) throw new ApiError(data?.error ?? `The server returned an error (${response.status}).`, response.status)
    return data
}
