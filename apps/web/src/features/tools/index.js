// Tools-Tab: Rendert die Calculator-Karten als Grid und mountet beim
// Klick einen generischen Live-Calculator in einem In-Place-Drawer.
//
// Pure-Calculator-Module (siehe ../../calculators/) liefern nur Logik.
// Diese Datei ist die einzige UI-Stelle, die DOM für Calculators baut –
// neue Calculator brauchen kein neues UI mehr.
import { $ } from '../../core/dom.js';
import { CALCULATORS, findCalculator } from '../../calculators/index.js';
import { openSpeciesPicker } from './species-picker.js';
import { iconHtml } from '../../ui/icons.js';

let currentId = null;

export function renderToolsGrid() {
    const grid = $('toolsGrid');
    if (!grid) return;
    if (grid.dataset.rendered === '1') return;
    grid.dataset.rendered = '1';

    grid.innerHTML = CALCULATORS.map(c => {
        const m = c.meta;
        return `
            <button type="button" class="tool-card" data-tool="${m.id}">
                <span class="tool-icon" aria-hidden="true">${iconHtml(m.icon)}</span>
                <span class="tool-copy">
                    <span class="tool-label">${m.label}</span>
                    <span class="tool-desc">${m.description}</span>
                </span>
            </button>
        `;
    }).join('');

    grid.addEventListener('click', e => {
        const btn = e.target.closest('.tool-card');
        if (btn) openCalculator(btn.dataset.tool);
    });
}

export function openCalculator(id) {
    const calc = findCalculator(id);
    if (!calc) return;
    currentId = id;
    const drawer = ensureDrawer();
    drawer.classList.toggle('co2-screen', calc.meta.id === 'co2-table');
    drawer.hidden = false;
    drawer.querySelector('[data-tool-icon]').innerHTML = iconHtml(calc.meta.icon);
    drawer.querySelector('[data-tool-title]').textContent = calc.meta.id === 'co2-table' ? 'CO₂ Rechner' : calc.meta.label;
    drawer.querySelector('[data-tool-desc]').textContent = calc.meta.description;
    drawer.querySelector('[data-tool-form]').innerHTML = renderForm(calc.meta);
    drawer.querySelector('[data-tool-result]').innerHTML = '';
    drawer.querySelector('[data-tool-warnings]').innerHTML = '';

    // Optional: Species-Picker-Button für Stocking-Rechner
    const extras = drawer.querySelector('[data-tool-extras]');
    extras.innerHTML = '';
    if (calc.meta.id === 'stocking') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-secondary';
        btn.innerHTML = `${iconHtml('animal')}<span>Fischart aus Datenbank wählen</span>`;
        btn.addEventListener('click', () => openSpeciesPicker({
            kind: 'fish',
            onSelect: sp => fillStockingFromSpecies(drawer, calc, sp)
        }));
        extras.appendChild(btn);
    }

    // Initial-Berechnung mit Defaults
    calculateAndRender(calc, readInput(drawer));
    bindLiveInputs(drawer, calc);
    drawer.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function closeCalculator() {
    const drawer = $('tool-drawer');
    if (drawer) drawer.hidden = true;
    currentId = null;
}

function ensureDrawer() {
    let drawer = $('tool-drawer');
    if (drawer) return drawer;
    drawer = document.createElement('section');
    drawer.id = 'tool-drawer';
    drawer.className = 'card tool-drawer';
    drawer.hidden = true;
    drawer.innerHTML = `
        <header class="tool-drawer-head">
            <span data-tool-icon aria-hidden="true"></span>
            <div>
                <h2 class="section-title" data-tool-title></h2>
                <p class="muted small" data-tool-desc></p>
            </div>
            <button type="button" class="btn-icon" data-tool-close aria-label="Rechner schließen">&times;</button>
        </header>
        <div class="tool-drawer-body">
            <div class="tool-form-col">
                <div class="tool-extras" data-tool-extras></div>
                <form data-tool-form></form>
            </div>
            <div class="tool-result-card" data-tool-result></div>
            <div class="tool-warnings" data-tool-warnings></div>
        </div>
    `;
    $('toolsGrid').insertAdjacentElement('afterend', drawer);
    drawer.querySelector('[data-tool-close]').addEventListener('click', closeCalculator);
    return drawer;
}

function renderForm(meta) {
    const tabs = meta.id === 'co2-table'
        ? '<div class="calc-tabs" aria-hidden="true"><span class="is-active">Dauertest</span><span>pH/KH Methode</span></div><h3 class="calc-group-title">Aquariumdaten</h3>'
        : '';
    const fields = meta.fields.map(f => {
        const id = `tool-${meta.id}-${f.key}`;
        const labelHTML = `<label for="${id}">${escape(f.label)}${f.unit ? ` <span class="unit">(${escape(f.unit)})</span>` : ''}</label>`;
        const helpHTML = f.help ? `<small class="muted small">${escape(f.help)}</small>` : '';
        if (f.type === 'select') {
            const opts = f.options.map(o =>
                `<option value="${escape(o.value)}"${o.value === f.default ? ' selected' : ''}>${escape(o.label)}</option>`
            ).join('');
            return `
                <div class="tool-row">
                    ${labelHTML}
                    <select id="${id}" data-key="${f.key}">${opts}</select>
                    ${helpHTML}
                </div>
            `;
        }
        const min = f.min !== undefined ? ` min="${f.min}"` : '';
        const max = f.max !== undefined ? ` max="${f.max}"` : '';
        const step = f.step !== undefined ? ` step="${f.step}"` : '';
        const dflt = f.default !== undefined ? ` value="${f.default}"` : '';
        return `
            <div class="tool-row">
                ${labelHTML}
                <input type="number" id="${id}" data-key="${f.key}"${min}${max}${step}${dflt}>
                ${helpHTML}
            </div>
        `;
    }).join('');
    return tabs + fields;
}

function readInput(drawer) {
    const input = {};
    drawer.querySelectorAll('[data-key]').forEach(el => {
        const key = el.dataset.key;
        if (el.tagName === 'SELECT') input[key] = el.value;
        else input[key] = el.value === '' ? undefined : Number(el.value);
    });
    return input;
}

function fillStockingFromSpecies(drawer, calc, sp) {
    const setVal = (key, val) => {
        const el = drawer.querySelector(`[data-key="${key}"]`);
        if (el && val !== null && val !== undefined) el.value = val;
    };
    if (sp.maxSizeCm) setVal('fishLengthCm', sp.maxSizeCm);
    if (sp.schoolingMin) setVal('minSchool', sp.schoolingMin);
    if (sp.minTankL) setVal('minTankL', sp.minTankL);
    // fishCount auf min. Schwarmgröße als Vorschlag
    if (sp.schoolingMin && sp.schoolingMin > 1) setVal('fishCount', sp.schoolingMin);

    // Drawer-Header zeigt jetzt die gewählte Spezies
    const desc = drawer.querySelector('[data-tool-desc]');
    desc.innerHTML = `<strong>${sp.commonDe || sp.scientificName}</strong> · <em>${sp.scientificName}</em> – Werte vorausgefüllt.`;

    calculateAndRender(calc, readInput(drawer));
}

function bindLiveInputs(drawer, calc) {
    drawer.querySelectorAll('[data-key]').forEach(el => {
        const ev = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(ev, () => calculateAndRender(calc, readInput(drawer)));
    });
}

function calculateAndRender(calc, input) {
    const drawer = $('tool-drawer');
    const resultEl = drawer.querySelector('[data-tool-result]');
    const warnEl = drawer.querySelector('[data-tool-warnings]');
    let out;
    try {
        out = calc.compute(input);
    } catch (err) {
        resultEl.innerHTML = `<div class="tool-error">Fehler: ${escape(err.message)}</div>`;
        return;
    }

    const formatted = calc.format ? calc.format(out.result) : null;
    if (!out.result || !formatted) {
        resultEl.innerHTML = `<p class="muted">Bitte Eingaben vervollständigen.</p>`;
    } else {
        resultEl.innerHTML = formatted.map(row => `
            <div class="tool-result-row${row.primary ? ' is-primary' : ''}">
                <span class="tool-result-label">${escape(row.label)}</span>
                <span class="tool-result-value">${escape(String(row.value))}${row.unit ? ` <span class="unit">${escape(row.unit)}</span>` : ''}</span>
            </div>
        `).join('');
    }

    const issuesFromResult = (out.result && out.result.issues) || [];
    const allWarnings = [...(out.warnings || []), ...issuesFromResult];
    if (allWarnings.length) {
        warnEl.innerHTML = allWarnings.map(w =>
            `<div class="tool-warning">${iconHtml('warning')}<span>${escape(w)}</span></div>`
        ).join('');
    } else {
        warnEl.innerHTML = '';
    }
}

function escape(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

export { currentId };
