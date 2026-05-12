import { $ } from '../../core/dom.js';
import { PROFILES } from '../../core/constants.js';
import { deepClone, escapeAttr } from '../../core/utils.js';
import { getState, makeTank, profileLabel, saveState } from '../../core/state.js';
import { toast } from '../../ui/toast.js';
import { openModal } from '../../ui/modal.js';
import { refreshAll } from '../../core/refresh.js';
import { iconHtml } from '../../ui/icons.js';

export function renderTankSelect() {
    const state = getState();
    const sel = $('tankSelect');
    sel.innerHTML = '';
    state.tanks.forEach(t => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = t.name;
        sel.appendChild(opt);
    });
    sel.value = state.activeTankId;
}

export function countStock(tank) {
    return tank.entries
        .filter(e => e.type === 'stock')
        .reduce((sum, e) => sum + (e.count || 0), 0);
}

export function renderTankList() {
    const state = getState();
    const list = $('tankList');
    list.innerHTML = '';
    state.tanks.forEach(t => {
        const row = document.createElement('div');
        row.className = 'tank-row' + (t.id === state.activeTankId ? ' is-active' : '');

        const info = document.createElement('div');
        info.className = 'tank-row-info';
        const strong = document.createElement('strong');
        strong.textContent = t.name;
        const meta = document.createElement('span');
        meta.className = 'tank-meta';
        const fishCount = countStock(t);
        const fishInfo = fishCount > 0 ? ` · ${fishCount} Fisch${fishCount !== 1 ? 'e' : ''}` : '';
        meta.textContent = `${profileLabel(t.profile)} · ${t.entries.length} Einträge${fishInfo}`;
        info.appendChild(strong);
        info.appendChild(meta);

        const actions = document.createElement('div');
        actions.className = 'tank-row-actions';
        actions.innerHTML = `
            <button data-action="profile" data-id="${t.id}" title="Profil ändern" aria-label="${escapeAttr(t.name)} – Profil ändern">${iconHtml('target')}</button>
            <button data-action="rename"  data-id="${t.id}" title="Umbenennen"    aria-label="${escapeAttr(t.name)} – Umbenennen">${iconHtml('edit')}</button>
            <button data-action="remove"  data-id="${t.id}" title="Becken löschen" aria-label="${escapeAttr(t.name)} – Becken löschen">${iconHtml('trash')}</button>
        `;

        row.appendChild(info);
        row.appendChild(actions);
        list.appendChild(row);
    });
}

export function addTank() {
    const state = getState();
    const nameInput = $('newTankName');
    const profSel = $('newTankProfile');
    const name = nameInput.value.trim();
    if (!name) {
        toast('Bitte einen Namen für das Becken eingeben.', 'error');
        nameInput.focus();
        return;
    }
    const id = 'tank-' + Date.now();
    state.tanks.push(makeTank(id, name, profSel.value));
    state.activeTankId = id;
    saveState();
    nameInput.value = '';
    profSel.value = 'freshwater';
    toast(`Becken "${name}" erstellt`, 'success');
    refreshAll();
}

export function renameTank(id) {
    const state = getState();
    const tank = state.tanks.find(t => t.id === id);
    if (!tank) return;
    openModal({
        title: 'Becken umbenennen',
        body: 'Wie soll das Becken heißen?',
        customHTML: `<label for="renameInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Neuer Name</label><input type="text" id="renameInput" value="${escapeAttr(tank.name)}" maxlength="50" style="width:100%;">`,
        confirmText: 'Speichern',
        onConfirm: () => {
            const v = $('renameInput').value.trim();
            if (!v) { toast('Name darf nicht leer sein.', 'error'); return false; }
            tank.name = v;
            saveState();
            refreshAll();
            toast('Becken umbenannt', 'success');
        }
    });
}

export function removeTank(id) {
    const state = getState();
    if (state.tanks.length === 1) {
        toast('Mindestens ein Becken muss bestehen bleiben.', 'warning');
        return;
    }
    const tank = state.tanks.find(t => t.id === id);
    if (!tank) return;
    openModal({
        title: 'Becken wirklich löschen?',
        body: `"${tank.name}" und alle ${tank.entries.length} Einträge werden unwiderruflich entfernt.`,
        confirmText: 'Löschen',
        confirmClass: 'btn-danger',
        onConfirm: () => {
            state.tanks = state.tanks.filter(t => t.id !== id);
            if (state.activeTankId === id) state.activeTankId = state.tanks[0].id;
            saveState();
            refreshAll();
            toast('Becken gelöscht', 'success');
        }
    });
}

export function changeTankProfile(id) {
    const state = getState();
    const tank = state.tanks.find(t => t.id === id);
    if (!tank) return;
    const opts = Object.entries(PROFILES).map(([k, v]) =>
        `<option value="${k}" ${k === tank.profile ? 'selected' : ''}>${v.label}</option>`
    ).join('');
    openModal({
        title: 'Profil ändern',
        body: `Idealwerte für "${tank.name}":`,
        customHTML: `<select id="profileInput" style="width:100%;padding:0.85rem;">${opts}</select>`,
        confirmText: 'Übernehmen',
        onConfirm: () => {
            const v = $('profileInput').value;
            tank.profile = v;
            if (v === 'custom' && !tank.ideal) {
                tank.ideal = deepClone(PROFILES.freshwater.ranges);
            }
            saveState();
            refreshAll();
            toast('Profil aktualisiert', 'success');
        }
    });
}

export function clearCurrentTank() {
    const state = getState();
    const tank = state.tanks.find(t => t.id === state.activeTankId);
    if (!tank.entries.length) {
        toast('Becken ist bereits leer.', 'info');
        return;
    }
    openModal({
        title: 'Becken-Daten löschen?',
        body: `Alle ${tank.entries.length} Einträge in "${tank.name}" werden unwiderruflich entfernt. Das Becken selbst bleibt bestehen.`,
        confirmText: 'Alle löschen',
        confirmClass: 'btn-danger',
        onConfirm: () => {
            tank.entries = [];
            saveState();
            refreshAll();
            toast('Alle Einträge gelöscht.', 'success');
        }
    });
}
