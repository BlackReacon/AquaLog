// Foto-Galerie pro Becken. Lädt /api/tanks/:id/photos beim Mount und
// rendert ein Grid aus Thumb-Cards. Klick auf Card → Lightbox mit
// Display-Variante. Upload via versteckten <input type=file>.
//
// Sichtbar nur wenn der User eingeloggt ist UND ein Cloud-Tank existiert.
// Aktuell ist v2 noch im LocalStorage-Modus (Sprint 3C steht aus); dieser
// Galerie-Tab erkennt das und zeigt einen freundlichen Hinweis.
import { $, trapFocus, bindEscape } from '../../core/dom.js';
import { api, ApiError, getAccessToken } from '../../core/api.js';
import { isLoggedIn, onSessionChange } from '../../core/session.js';
import { toast } from '../../ui/toast.js';
import { iconHtml } from '../../ui/icons.js';

let activeTankId = null;
let mounted = false;
let photos = [];
let modalTriggerEl = null;
let trapCleanup = null;
let escapeCleanup = null;

const KIND_BADGE = {
    measurement: 'dashboard', wc: 'water', stock: 'animal', algae: 'leaf',
    general: 'camera', animal: 'aquarium', brood: 'egg'
};

export async function renderGallery() {
    if (!mounted) {
        bindBootstrap();
        mounted = true;
    }
    if (!isLoggedIn()) {
        showLoginHint();
        return;
    }
    await ensureCloudTank();
    if (!activeTankId) return;
    await loadAndRender();
}

function showLoginHint() {
    const wrap = $('photoGallery');
    if (!wrap) return;
    wrap.innerHTML = `
        <div class="gallery-empty">
            <div class="gallery-empty-icon">${iconHtml('camera')}</div>
            <h3>Foto-Galerie braucht ein Konto</h3>
            <p class="muted">
                Damit deine Fotos auf allen Geräten verfügbar sind, brauchst
                du ein kostenloses Konto. Melde dich unter <strong>Einstellungen
                → Cloud-Sync</strong> an.
            </p>
        </div>
    `;
    activeTankId = null;
}

async function ensureCloudTank() {
    try {
        const tanks = await api.get('/api/tanks');
        if (!tanks.length) {
            $('photoGallery').innerHTML = `
                <div class="gallery-empty">
                    <div class="gallery-empty-icon">${iconHtml('aquarium')}</div>
                    <h3>Noch kein Cloud-Becken</h3>
                    <p class="muted">
                        Übernimm zuerst deine lokalen Daten in die Cloud
                        (<strong>Einstellungen → Cloud-Sync → Lokale Daten in die
                        Cloud übernehmen</strong>) oder lege ein neues Becken an.
                    </p>
                </div>
            `;
            activeTankId = null;
            return;
        }
        if (!activeTankId || !tanks.some(t => t.id === activeTankId)) {
            activeTankId = tanks[0].id;
        }
        renderTankSelector(tanks);
    } catch (err) {
        $('photoGallery').innerHTML = `<div class="tool-error">Verbindung fehlgeschlagen.</div>`;
        if (err instanceof ApiError && err.status === 401) {
            // Token weg – Modal triggern lassen
        }
    }
}

function renderTankSelector(tanks) {
    let bar = $('photoTankBar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'photoTankBar';
        bar.className = 'photo-tank-bar';
        $('photoGallery').parentElement.insertBefore(bar, $('photoGallery'));
    }
    bar.innerHTML = `
        <label for="photoTankSelect">Becken</label>
        <select id="photoTankSelect">
            ${tanks.map(t => `<option value="${t.id}"${t.id === activeTankId ? ' selected' : ''}>${escape(t.name)}</option>`).join('')}
        </select>
        <div class="photo-tank-bar-actions">
            <button type="button" id="photoUploadBtn" class="btn-primary">
                ${iconHtml('upload')}<span>Foto hochladen</span>
            </button>
        </div>
    `;
    bar.querySelector('#photoTankSelect').addEventListener('change', e => {
        activeTankId = Number(e.target.value);
        loadAndRender();
    });
    bar.querySelector('#photoUploadBtn').addEventListener('click', triggerUpload);
}

async function loadAndRender() {
    const wrap = $('photoGallery');
    wrap.innerHTML = `<div class="muted">Lade Fotos…</div>`;
    try {
        photos = await api.get(`/api/tanks/${activeTankId}/photos`, { limit: 200 });
    } catch (err) {
        wrap.innerHTML = `<div class="tool-error">${err instanceof ApiError ? escape(err.message) : 'Fehler beim Laden.'}</div>`;
        return;
    }
    if (!photos.length) {
        wrap.innerHTML = `
            <div class="gallery-empty">
                <div class="gallery-empty-icon">${iconHtml('plant')}</div>
                <h3>Noch keine Fotos</h3>
                <p class="muted">Klick auf „Foto hochladen", um den ersten Schnappschuss von deinem Becken zu speichern.</p>
            </div>
        `;
        return;
    }
    wrap.innerHTML = photos.map(renderCard).join('');
    wrap.querySelectorAll('[data-photo-id]').forEach(card => {
        card.addEventListener('click', e => {
            if (e.target.closest('[data-action="delete"]')) return;
            openLightbox(Number(card.dataset.photoId));
        });
    });
    wrap.querySelectorAll('[data-action="delete"]').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            const id = Number(btn.closest('[data-photo-id]').dataset.photoId);
            handleDelete(id);
        });
    });
    lazyLoadThumbs();
}

function renderCard(p) {
    return `
        <article class="photo-card" data-photo-id="${p.id}">
            <div class="photo-thumb">
                <img loading="lazy"
                     src="${authedUrl(p.urls.thumb)}"
                     alt="${escape(p.caption || 'Foto')}"
                     width="320" height="320">
                <span class="photo-badge">${iconHtml(KIND_BADGE[p.relatedType] || 'camera')}</span>
                <button type="button" class="photo-delete" data-action="delete" aria-label="Foto löschen">${iconHtml('trash')}</button>
            </div>
            <div class="photo-meta">
                ${p.caption ? `<div class="photo-caption">${escape(p.caption)}</div>` : ''}
                <div class="photo-date">${formatDate(p.takenAt)}</div>
                ${p.tags?.length ? `<div class="photo-tags">${p.tags.map(t => `<span class="sp-tag">${escape(t)}</span>`).join('')}</div>` : ''}
            </div>
        </article>
    `;
}

// Bilder werden authentifiziert ausgeliefert. Wir hängen den Token als
// Query-Parameter an? Nein — dann wäre er in URL-Logs sichtbar.
// Stattdessen: Bilder mit fetch+blobURL laden.
function authedUrl(path) {
    return `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="320" height="320" fill="#0c1e3a"/></svg>')}#__photo=${encodeURIComponent(path)}`;
}

// Nach dem Initial-Render: für jedes <img> mit data-src den authed Blob laden.
// Da wir im obigen renderCard das src direkt setzen, brauchen wir einen
// Post-Process-Schritt. Einfacher: wir machen src=Placeholder + lazy-loader.
function lazyLoadThumbs() {
    // Implementiert via IntersectionObserver, falls verfügbar.
    if (!('IntersectionObserver' in window)) {
        document.querySelectorAll('.photo-thumb img').forEach(loadOne);
        return;
    }
    const io = new IntersectionObserver(entries => {
        for (const e of entries) {
            if (e.isIntersecting) { loadOne(e.target); io.unobserve(e.target); }
        }
    }, { rootMargin: '200px' });
    document.querySelectorAll('.photo-thumb img').forEach(img => io.observe(img));
}

async function loadOne(img) {
    const src = img.getAttribute('src');
    const m = src && src.match(/#__photo=(.+)$/);
    if (!m) return;
    const path = decodeURIComponent(m[1]);
    try {
        const res = await fetch(path, {
            headers: { Authorization: `Bearer ${getAccessToken()}` },
            credentials: 'include'
        });
        if (!res.ok) return;
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        img.src = url;
        img.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
    } catch { /* ignore */ }
}

function triggerUpload() {
    let input = $('photoFileInput');
    if (!input) {
        input = document.createElement('input');
        input.type = 'file';
        input.id = 'photoFileInput';
        input.hidden = true;
        input.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif';
        input.multiple = true;
        document.body.appendChild(input);
        input.addEventListener('change', handleFiles);
    }
    input.value = '';
    input.click();
}

async function handleFiles(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (!activeTankId) {
        toast('Erst ein Becken auswählen.', 'error');
        return;
    }
    const btn = $('photoUploadBtn');
    btn.disabled = true;
    let ok = 0;
    for (const f of files) {
        try {
            await uploadOne(f);
            ok++;
        } catch (err) {
            toast(`„${f.name}" fehlgeschlagen: ${err.message || 'Fehler'}`, 'error', 5000);
        }
    }
    btn.disabled = false;
    if (ok > 0) {
        toast(`${ok} Foto${ok !== 1 ? 's' : ''} hochgeladen`, 'success');
        await loadAndRender();
        lazyLoadThumbs();
    }
}

async function uploadOne(file) {
    const fd = new FormData();
    fd.append('file', file, file.name);
    fd.append('tankId', String(activeTankId));
    fd.append('relatedType', 'general');

    const res = await fetch('/api/photos', {
        method: 'POST',
        body: fd,
        headers: { Authorization: `Bearer ${getAccessToken()}` },
        credentials: 'include'
    });
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `HTTP ${res.status}`);
    }
    return res.json();
}

async function handleDelete(id) {
    if (!confirm('Foto wirklich löschen?')) return;
    try {
        await api.delete(`/api/photos/${id}`);
        toast('Foto gelöscht.', 'success');
        await loadAndRender();
        lazyLoadThumbs();
    } catch (err) {
        toast(`Löschen fehlgeschlagen: ${err.message || 'Fehler'}`, 'error');
    }
}

// ── Lightbox ──
let lightbox = null;
function openLightbox(photoId) {
    const p = photos.find(x => x.id === photoId);
    if (!p) return;
    if (!lightbox) {
        lightbox = document.createElement('div');
        lightbox.id = 'photo-lightbox';
        lightbox.innerHTML = `
            <div class="lightbox-dialog" role="dialog" aria-modal="true" aria-label="Foto-Ansicht">
                <button type="button" class="lightbox-close" aria-label="Schließen">&times;</button>
                <img alt="" />
                <div class="lightbox-meta"></div>
            </div>
        `;
        document.body.appendChild(lightbox);
        lightbox.addEventListener('click', e => {
            if (e.target === lightbox || e.target.matches('.lightbox-close')) close();
        });
    }
    modalTriggerEl = document.activeElement;
    const img = lightbox.querySelector('img');
    const meta = lightbox.querySelector('.lightbox-meta');
    img.src = '';
    fetch(p.urls.display, {
        headers: { Authorization: `Bearer ${getAccessToken()}` },
        credentials: 'include'
    }).then(r => r.ok ? r.blob() : null).then(blob => {
        if (blob) img.src = URL.createObjectURL(blob);
    });
    meta.innerHTML = `
        ${p.caption ? `<div class="lightbox-caption">${escape(p.caption)}</div>` : ''}
        <div class="muted small">${formatDate(p.takenAt)} · ${p.width}×${p.height}</div>
        ${p.tags?.length ? `<div>${p.tags.map(t => `<span class="sp-tag">${escape(t)}</span>`).join(' ')}</div>` : ''}
    `;
    lightbox.classList.add('is-open');

    if (trapCleanup) trapCleanup();
    if (escapeCleanup) escapeCleanup();
    trapCleanup = trapFocus(lightbox.querySelector('.lightbox-dialog'));
    escapeCleanup = bindEscape(() => close());

    setTimeout(() => lightbox.querySelector('.lightbox-close').focus(), 50);
}
function close() { 
    if (lightbox) lightbox.classList.remove('is-open'); 
    if (trapCleanup) { trapCleanup(); trapCleanup = null; }
    if (escapeCleanup) { escapeCleanup(); escapeCleanup = null; }
    if (modalTriggerEl) { modalTriggerEl.focus(); modalTriggerEl = null; }
}

// ── Boot ──
function bindBootstrap() {
    onSessionChange(() => {
        if (!isLoggedIn()) showLoginHint();
        else if ($('photoGallery')) renderGallery();
    });
}

function escape(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function formatDate(iso) {
    if (!iso) return '–';
    try { return new Date(iso).toLocaleDateString('de-DE'); } catch { return iso; }
}
