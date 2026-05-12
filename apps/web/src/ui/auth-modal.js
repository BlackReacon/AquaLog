// Self-contained Auth-Overlay (Login/Register), das ohne Eingriff
// ins bestehende index.html eingehängt wird. Wird von events.js
// (Settings-Tab "Cloud-Sync"-Section) und vom Optionalen automatischen
// Bootstrap aufgerufen.
import { login, register, logout, isLoggedIn, getCurrentUser, onSessionChange } from '../core/session.js';
import { ApiError } from '../core/api.js';
import { toast } from './toast.js';
import { $, trapFocus, bindEscape } from '../core/dom.js';

let overlay = null;
let onSuccess = null;
let modalTriggerEl = null;
let trapCleanup = null;
let escapeCleanup = null;

function buildOverlay() {
    const wrap = document.createElement('div');
    wrap.id = 'auth-overlay';
    wrap.className = 'modal-wrap';
    wrap.hidden = true;
    wrap.innerHTML = `
        <div class="modal-backdrop" data-close></div>
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <div class="modal-content">
                <h3 id="auth-title">Cloud-Sync aktivieren</h3>
                <div class="auth-tabs" role="tablist">
                    <button type="button" class="auth-tab is-active" data-mode="login" role="tab">Anmelden</button>
                    <button type="button" class="auth-tab" data-mode="register" role="tab">Registrieren</button>
                </div>
                <form id="auth-form" novalidate>
                    <div class="auth-row" data-only="register">
                        <label for="auth-name">Anzeigename</label>
                        <input type="text" id="auth-name" autocomplete="name" maxlength="80">
                    </div>
                    <div class="auth-row">
                        <label for="auth-email">E-Mail</label>
                        <input type="email" id="auth-email" autocomplete="email" required>
                    </div>
                    <div class="auth-row">
                        <label for="auth-password">Passwort</label>
                        <input type="password" id="auth-password" autocomplete="current-password" required minlength="10">
                        <small class="auth-hint" data-only="register">Mindestens 10 Zeichen.</small>
                    </div>
                    <div class="auth-row" data-only="register">
                        <label for="auth-mode">Nutzungsart</label>
                        <select id="auth-mode">
                            <option value="home" selected>Heim-Aquarianer</option>
                            <option value="breeder">Züchter (Stammbaum, Genetik, Wettbewerbe)</option>
                            <option value="club">Verein/Familie (geteilte Becken)</option>
                        </select>
                    </div>
                    <div class="auth-error" data-error hidden></div>
                    <div class="modal-buttons">
                        <button type="button" class="btn-secondary" data-close>Abbrechen</button>
                        <button type="submit" class="btn-primary" data-submit>Anmelden</button>
                    </div>
                </form>
                <p class="auth-privacy">
                    Cloud-Sync ist optional. Ohne Konto bleibt AquaLog wie gewohnt
                    rein lokal in deinem Browser.
                </p>
            </div>
        </div>
    `;
    document.body.appendChild(wrap);
    return wrap;
}

function setMode(mode) {
    overlay.querySelectorAll('.auth-tab').forEach(t => {
        const active = t.dataset.mode === mode;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    overlay.querySelectorAll('[data-only]').forEach(el => {
        const visible = el.dataset.only === mode;
        el.hidden = !visible;
    });
    overlay.querySelector('[data-submit]').textContent = mode === 'register' ? 'Konto erstellen' : 'Anmelden';
    overlay.dataset.mode = mode;
    setError(null);
    overlay.querySelector('#auth-email')?.focus();
}

function setError(msg) {
    const el = overlay.querySelector('[data-error]');
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = msg;
}

function close() {
    if (!overlay) return;
    overlay.hidden = true;
    onSuccess = null;
    if (trapCleanup) { trapCleanup(); trapCleanup = null; }
    if (escapeCleanup) { escapeCleanup(); escapeCleanup = null; }
    if (modalTriggerEl) { modalTriggerEl.focus(); modalTriggerEl = null; }
}

async function handleSubmit(e) {
    e.preventDefault();
    const mode = overlay.dataset.mode || 'login';
    const email = overlay.querySelector('#auth-email').value.trim();
    const password = overlay.querySelector('#auth-password').value;
    const submit = overlay.querySelector('[data-submit]');
    submit.disabled = true;
    setError(null);

    try {
        if (mode === 'register') {
            const displayName = overlay.querySelector('#auth-name').value.trim() || email.split('@')[0];
            const userMode = overlay.querySelector('#auth-mode').value;
            await register({ email, password, displayName, mode: userMode });
            toast(`Konto erstellt – willkommen, ${displayName}`, 'success');
        } else {
            const user = await login({ email, password });
            toast(`Hallo, ${user.displayName}`, 'success');
        }
        close();
        if (onSuccess) onSuccess(getCurrentUser());
    } catch (err) {
        if (err instanceof ApiError) {
            if (err.status === 409) setError('Diese E-Mail ist bereits registriert.');
            else if (err.status === 401) setError('E-Mail oder Passwort ungültig.');
            else if (err.status === 400 && err.issues?.length) {
                setError(err.issues.map(i => `${i.path}: ${i.message}`).join(', '));
            } else setError(err.message || 'Vorgang fehlgeschlagen.');
        } else {
            setError('Verbindung zum Server fehlgeschlagen.');
        }
    } finally {
        submit.disabled = false;
    }
}

export function openAuthModal(initialMode = 'login', successCb = null) {
    if (!overlay) {
        overlay = buildOverlay();
        overlay.addEventListener('click', e => {
            if (e.target.matches('[data-close]')) close();
        });
        overlay.querySelector('.auth-tabs').addEventListener('click', e => {
            const btn = e.target.closest('.auth-tab');
            if (btn) setMode(btn.dataset.mode);
        });
        overlay.querySelector('#auth-form').addEventListener('submit', handleSubmit);
    }
    modalTriggerEl = document.activeElement;
    onSuccess = successCb;
    overlay.hidden = false;
    setMode(initialMode);

    if (trapCleanup) trapCleanup();
    if (escapeCleanup) escapeCleanup();
    trapCleanup = trapFocus(overlay.querySelector('.modal'));
    escapeCleanup = bindEscape(() => close());
}

export function closeAuthModal() {
    close();
}

export async function logoutAndNotify() {
    await logout();
    toast('Abgemeldet.', 'info');
}

export function bindAuthStatusUI({ statusEl, loginBtn, registerBtn, logoutBtn }) {
    function render(user) {
        if (user) {
            if (statusEl) statusEl.textContent = `Angemeldet als ${user.displayName} (${user.email})`;
            if (loginBtn) loginBtn.hidden = true;
            if (registerBtn) registerBtn.hidden = true;
            if (logoutBtn) logoutBtn.hidden = false;
        } else {
            if (statusEl) statusEl.textContent = 'Nicht angemeldet – Daten bleiben lokal.';
            if (loginBtn) loginBtn.hidden = false;
            if (registerBtn) registerBtn.hidden = false;
            if (logoutBtn) logoutBtn.hidden = true;
        }
    }
    render(getCurrentUser());
    onSessionChange(render);
    if (loginBtn) loginBtn.addEventListener('click', () => openAuthModal('login'));
    if (registerBtn) registerBtn.addEventListener('click', () => openAuthModal('register'));
    if (logoutBtn) logoutBtn.addEventListener('click', logoutAndNotify);
}

export { isLoggedIn };
