// Schmaler fetch-Wrapper für die AquaLog-Backend-API.
// - Access-Token im Speicher (+ sessionStorage für Page-Reload-Survive)
// - 401 → einmaliger transparenter /auth/refresh-Versuch, dann Retry
// - Refresh-Token läuft als HttpOnly-Cookie, also nichts in JS-Land
// - Eigene ApiError-Klasse mit Status, Code, Issues (zod) für UI-Mapping

const ACCESS_KEY = 'aqualog_at';

let accessToken = null;
let refreshing = null; // shared Promise für parallele 401s

export function getAccessToken() {
    if (accessToken) return accessToken;
    try {
        accessToken = sessionStorage.getItem(ACCESS_KEY);
    } catch { /* private mode etc. */ }
    return accessToken;
}

export function setAccessToken(token) {
    accessToken = token || null;
    try {
        if (token) sessionStorage.setItem(ACCESS_KEY, token);
        else sessionStorage.removeItem(ACCESS_KEY);
    } catch { /* ignore */ }
}

export function clearAccessToken() {
    setAccessToken(null);
}

export class ApiError extends Error {
    constructor({ status, code, message, issues }) {
        super(message || code || `HTTP ${status}`);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.issues = issues;
    }
}

async function refreshAccessToken() {
    if (refreshing) return refreshing;
    refreshing = (async () => {
        const res = await fetch('/api/auth/refresh', {
            method: 'POST',
            credentials: 'include'
        });
        if (!res.ok) {
            clearAccessToken();
            return null;
        }
        const body = await res.json();
        setAccessToken(body.accessToken);
        return body.accessToken;
    })().finally(() => { refreshing = null; });
    return refreshing;
}

async function doFetch(path, init, { auth = true } = {}) {
    const headers = new Headers(init.headers || {});
    if (auth) {
        const t = getAccessToken();
        if (t) headers.set('Authorization', `Bearer ${t}`);
    }
    if (init.body && !headers.has('Content-Type') && typeof init.body === 'string') {
        headers.set('Content-Type', 'application/json');
    }
    return fetch(path, { ...init, headers, credentials: 'include' });
}

async function parseError(res) {
    let body = null;
    try { body = await res.json(); } catch { /* not json */ }
    return new ApiError({
        status: res.status,
        code: body?.error,
        message: body?.message,
        issues: body?.issues
    });
}

export async function apiRequest(path, { method = 'GET', body, query, auth = true, retried = false } = {}) {
    const url = query ? path + '?' + new URLSearchParams(query) : path;
    const init = { method };
    if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);

    const res = await doFetch(url, init, { auth });
    if (res.ok) {
        if (res.status === 204) return null;
        const ctype = res.headers.get('content-type') || '';
        return ctype.includes('application/json') ? res.json() : res.text();
    }

    // 401 → einmal Refresh versuchen, dann Retry. Nicht für /auth/* selbst.
    if (res.status === 401 && auth && !retried && !path.startsWith('/api/auth/')) {
        const newToken = await refreshAccessToken();
        if (newToken) return apiRequest(path, { method, body, query, auth, retried: true });
    }

    throw await parseError(res);
}

// ── Convenience-Helfer ──
export const api = {
    get: (p, q) => apiRequest(p, { method: 'GET', query: q }),
    post: (p, body) => apiRequest(p, { method: 'POST', body }),
    patch: (p, body) => apiRequest(p, { method: 'PATCH', body }),
    put: (p, body) => apiRequest(p, { method: 'PUT', body }),
    delete: (p, body) => apiRequest(p, { method: 'DELETE', body })
};

// ── Auth-spezifische Calls (auth=false, da kein Token nötig) ──
export const authApi = {
    register: (payload) => apiRequest('/api/auth/register', { method: 'POST', body: payload, auth: false }),
    login:    (payload) => apiRequest('/api/auth/login',    { method: 'POST', body: payload, auth: false }),
    logout:   ()        => apiRequest('/api/auth/logout',   { method: 'POST' }),
    me:       ()        => apiRequest('/api/auth/me',       { method: 'GET' })
};
