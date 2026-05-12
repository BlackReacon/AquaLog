import { api, authApi, setAccessToken, clearAccessToken, getAccessToken, ApiError } from './api.js';

let currentUser = null;
const listeners = new Set();

export function getCurrentUser() {
    return currentUser;
}

export function isLoggedIn() {
    return !!currentUser;
}

export function onSessionChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

function emit() {
    for (const fn of listeners) {
        try { fn(currentUser); } catch { /* swallow */ }
    }
}

export async function bootstrapSession() {
    if (!getAccessToken()) {
        currentUser = null;
        return null;
    }
    try {
        currentUser = await authApi.me();
    } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
            currentUser = null;
            clearAccessToken();
        } else {
            // Netzwerkfehler etc. – Session bleibt unverändert, Caller entscheidet
            throw err;
        }
    }
    emit();
    return currentUser;
}

export async function login({ email, password }) {
    const result = await authApi.login({ email, password });
    setAccessToken(result.accessToken);
    currentUser = result.user;
    emit();
    return currentUser;
}

export async function register({ email, password, displayName, mode = 'home' }) {
    const result = await authApi.register({ email, password, displayName, mode });
    setAccessToken(result.accessToken);
    currentUser = result.user;
    emit();
    return currentUser;
}

export async function logout() {
    try { await authApi.logout(); } catch { /* ignore – wir leeren lokal */ }
    clearAccessToken();
    currentUser = null;
    emit();
}

export async function importLocalState(state) {
    return api.post('/api/migration/import', state);
}
