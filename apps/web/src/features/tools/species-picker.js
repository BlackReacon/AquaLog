// Species-Search-Modal: schmaler Floating-Picker, lädt /api/species
// und ruft beim Auswählen einen Callback mit der gewählten Spezies auf.
import { api, ApiError } from '../../core/api.js';
import { iconHtml } from '../../ui/icons.js';
import { $, trapFocus, bindEscape } from '../../core/dom.js';

let overlay = null;
let onPick = null;
let searchTimer = null;
let activeKind = '';
let modalTriggerEl = null;
let trapCleanup = null;
let escapeCleanup = null;

function build() {
    const w = document.createElement('div');
    w.id = 'species-picker';
    w.className = 'modal-wrap';
    w.hidden = true;
    w.innerHTML = `
        <div class="sp-backdrop" data-close></div>
        <div class="sp-dialog" role="dialog" aria-modal="true" aria-labelledby="sp-title">
            <header class="sp-header">
                <div>
                    <h3 id="sp-title">Spezies-Datenbank</h3>
                    <p class="sp-subtitle">Werte werden automatisch in den Rechner übernommen.</p>
                </div>
                <button type="button" class="sp-close" data-close aria-label="Schließen">&times;</button>
            </header>
            <div class="sp-controls">
                <div class="sp-search-wrap">
                    <span class="sp-search-icon" aria-hidden="true">${iconHtml('search')}</span>
                    <input type="search" id="sp-search" placeholder="z.B. Neon, Anubias, Garnele…" autocomplete="off" autocapitalize="off">
                </div>
                <div class="sp-kind-tabs" role="tablist" id="sp-kind-tabs">
                    <button type="button" class="sp-kind-tab is-active" data-kind=""        role="tab">Alle</button>
                    <button type="button" class="sp-kind-tab"           data-kind="fish"   role="tab">${iconHtml('animal')}<span>Fische</span></button>
                    <button type="button" class="sp-kind-tab"           data-kind="invert" role="tab">${iconHtml('animal')}<span>Wirbellose</span></button>
                    <button type="button" class="sp-kind-tab"           data-kind="plant"  role="tab">${iconHtml('plant')}<span>Pflanzen</span></button>
                </div>
            </div>
            <div class="sp-results" id="sp-results"></div>
            <footer class="sp-footer">
                <span class="sp-footer-info" id="sp-info"></span>
                <button type="button" class="btn-secondary" data-close>Abbrechen</button>
            </footer>
        </div>
    `;
    document.body.appendChild(w);
    return w;
}

function close() {
    if (overlay) overlay.hidden = true;
    onPick = null;
    if (trapCleanup) { trapCleanup(); trapCleanup = null; }
    if (escapeCleanup) { escapeCleanup(); escapeCleanup = null; }
    if (modalTriggerEl) { modalTriggerEl.focus(); modalTriggerEl = null; }
}

async function loadResults() {
    const list = overlay.querySelector('#sp-results');
    const info = overlay.querySelector('#sp-info');
    const q = overlay.querySelector('#sp-search').value.trim();
    const kind = activeKind;
    list.innerHTML = `<div class="sp-empty">Lade…</div>`;
    info.textContent = '';
    try {
        const params = { limit: 100 };
        if (q) params.q = q;
        if (kind) params.kind = kind;
        const data = await api.get('/api/species', params);
        if (!data.items.length) {
            list.innerHTML = `<div class="sp-empty">
                <div class="sp-empty-icon">${iconHtml('aquarium')}</div>
                <p>${q ? `Keine Treffer für „${escape(q)}"` : 'Keine Einträge in dieser Kategorie.'}</p>
            </div>`;
            return;
        }
        list.innerHTML = data.items.map(sp => `
            <button type="button" class="sp-item" data-id="${sp.id}">
                <span class="sp-kind-badge sp-kind-${sp.kind}" aria-hidden="true">${iconHtml(KIND_ICON[sp.kind] || 'animal')}</span>
                <div class="sp-item-body">
                    <div class="sp-item-head">
                        <strong>${escape(sp.commonDe || sp.scientificName)}</strong>
                        ${sp.difficulty ? `<span class="sp-difficulty sp-difficulty-${sp.difficulty}">${DIFFICULTY_LABEL[sp.difficulty]}</span>` : ''}
                    </div>
                    <em class="sp-latin">${escape(sp.scientificName)}</em>
                    <div class="sp-tags">
                        ${sp.maxSizeCm ? `<span class="sp-tag">${iconHtml('ruler')}<span>${sp.maxSizeCm} cm</span></span>` : ''}
                        ${sp.minTankL ? `<span class="sp-tag">${iconHtml('water')}<span>≥ ${sp.minTankL} L</span></span>` : ''}
                        ${sp.schoolingMin && sp.schoolingMin > 1 ? `<span class="sp-tag">${iconHtml('animal')}<span>Schwarm ${sp.schoolingMin}+</span></span>` : ''}
                        ${(sp.minTemp != null && sp.maxTemp != null) ? `<span class="sp-tag">${iconHtml('temperature')}<span>${sp.minTemp}–${sp.maxTemp} °C</span></span>` : ''}
                        ${(sp.minPh != null && sp.maxPh != null) ? `<span class="sp-tag">${iconHtml('measurement')}<span>pH ${sp.minPh}–${sp.maxPh}</span></span>` : ''}
                    </div>
                </div>
                <span class="sp-arrow" aria-hidden="true">→</span>
            </button>
        `).join('');
        list._items = data.items;
        info.textContent = `${data.items.length} von ${data.total} Spezies`;
    } catch (err) {
        list.innerHTML = `<div class="tool-error">${err instanceof ApiError ? escape(err.message) : 'Verbindung zum Server fehlgeschlagen.'}</div>`;
    }
}

const DIFFICULTY_LABEL = {
    beginner:     '🟢 Einsteiger',
    intermediate: '🟡 Fortgeschritten',
    advanced:     'Anspruchsvoll'
};

const KIND_ICON = { fish: 'animal', invert: 'animal', plant: 'plant' };

export function openSpeciesPicker({ kind = '', onSelect } = {}) {
    if (!overlay) {
        overlay = build();
        overlay.addEventListener('click', e => {
            if (e.target.matches('[data-close]')) { close(); return; }
            const item = e.target.closest('.sp-item');
            if (item) {
                const id = Number(item.dataset.id);
                const list = overlay.querySelector('#sp-results');
                const sp = (list._items || []).find(x => x.id === id);
                if (sp && onPick) onPick(sp);
                close();
                return;
            }
            const tab = e.target.closest('.sp-kind-tab');
            if (tab) {
                activeKind = tab.dataset.kind;
                overlay.querySelectorAll('.sp-kind-tab').forEach(t => {
                    t.classList.toggle('is-active', t === tab);
                });
                loadResults();
            }
        });
        overlay.querySelector('#sp-search').addEventListener('input', () => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(loadResults, 220);
        });
    }
    modalTriggerEl = document.activeElement;
    onPick = onSelect;
    overlay.hidden = false;
    activeKind = kind || '';
    overlay.querySelectorAll('.sp-kind-tab').forEach(t => {
        t.classList.toggle('is-active', t.dataset.kind === activeKind);
    });
    overlay.querySelector('#sp-search').value = '';
    
    if (trapCleanup) trapCleanup();
    if (escapeCleanup) escapeCleanup();
    trapCleanup = trapFocus(overlay.querySelector('.sp-dialog'));
    escapeCleanup = bindEscape(() => close());

    setTimeout(() => overlay.querySelector('#sp-search').focus(), 60);
    loadResults();
}

function escape(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
