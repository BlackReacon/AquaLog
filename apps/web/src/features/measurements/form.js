import { $ } from '../../core/dom.js';
import { PARAM_KEYS } from '../../core/constants.js';
import { numOrNull, todayISO, sortEntries } from '../../core/utils.js';
import { activeTank, saveState } from '../../core/state.js';
import { toast } from '../../ui/toast.js';
import { switchTab } from '../../core/router.js';
import { refreshAll } from '../../core/refresh.js';
import { validateField, clearFieldError } from './validation.js';
import { iconHtml } from '../../ui/icons.js';

export function handleSubmit(e) {
    e.preventDefault();

    let valid = true;
    PARAM_KEYS.forEach(k => {
        if (!validateField(k)) valid = false;
    });
    if (!valid) {
        toast('Bitte Eingaben prüfen.', 'error');
        return;
    }

    const editId = $('editId').value;
    const tank = activeTank();

    const data = {
        type: 'measurement',
        date: $('date').value || todayISO(),
        temp: numOrNull($('temp').value),
        ph:   numOrNull($('ph').value),
        kh:   numOrNull($('kh').value),
        gh:   numOrNull($('gh').value),
        no2:  numOrNull($('no2').value),
        no3:  numOrNull($('no3').value),
        nh4:  numOrNull($('nh4').value),
        co2:  numOrNull($('co2').value),
        notes: $('notes').value.trim()
    };

    if (editId) {
        const idx = tank.entries.findIndex(en => en.id === editId);
        if (idx !== -1) {
            tank.entries[idx] = { ...tank.entries[idx], ...data };
            sortEntries(tank);
            saveState();
            clearEditState();
            refreshAll();
            switchTab('overview');
            toast('Eintrag aktualisiert', 'success');
            return;
        }
    }

    tank.entries.unshift({
        id: 'e-' + Date.now(),
        ...data,
        timestamp: Date.now()
    });
    sortEntries(tank);
    saveState();
    $('aqForm').reset();
    $('date').value = todayISO();
    $('optionalFields').classList.remove('active');
    $('toggleOptional').innerHTML = `${iconHtml('add')}<span>Mehr Parameter (GH, NO₂, NO₃…)</span>`;
    refreshAll();
    switchTab('overview');
    toast('Messung gespeichert!', 'success');
}

export function startEdit(id) {
    const tank = activeTank();
    const entry = tank.entries.find(e => e.id === id);
    if (!entry) return;
    if (entry.type === 'wc') {
        toast('Wasserwechsel-Einträge können nur gelöscht werden.', 'info');
        return;
    }
    $('editId').value = entry.id;
    $('date').value = entry.date;
    PARAM_KEYS.forEach(k => {
        const el = $(k);
        if (el) el.value = entry[k] !== null && entry[k] !== undefined ? entry[k] : '';
    });
    $('notes').value = entry.notes || '';
    const hasOpt = ['gh', 'no2', 'no3', 'nh4', 'co2'].some(k => entry[k] !== null && entry[k] !== undefined);
    if (hasOpt) {
        $('optionalFields').classList.add('active');
        $('toggleOptional').innerHTML = `${iconHtml('minus')}<span>Weniger Parameter</span>`;
    }
    $('formTitle').textContent = 'Eintrag bearbeiten';
    $('submitBtn').innerHTML = `${iconHtml('save')}<span>Änderungen speichern</span>`;
    $('cancelEdit').hidden = false;
    switchTab('entry');
}

export function clearEditState() {
    $('editId').value = '';
    $('aqForm').reset();
    $('date').value = todayISO();
    $('formTitle').textContent = 'Neue Messung';
    $('submitBtn').innerHTML = `${iconHtml('save')}<span>Messung speichern</span>`;
    $('cancelEdit').hidden = true;
    $('optionalFields').classList.remove('active');
    $('toggleOptional').innerHTML = `${iconHtml('add')}<span>Mehr Parameter (GH, NO₂, NO₃…)</span>`;
    PARAM_KEYS.forEach(clearFieldError);
}

export function prefillFromLast() {
    const tank = activeTank();
    const last = tank.entries.find(e => e.type !== 'wc');
    if (!last) {
        toast('Noch kein vorheriger Eintrag vorhanden.', 'info');
        return;
    }
    $('date').value = todayISO();
    PARAM_KEYS.forEach(k => {
        const el = $(k);
        if (el && last[k] !== null && last[k] !== undefined) el.value = last[k];
    });
    const hasOpt = ['gh', 'no2', 'no3', 'nh4', 'co2'].some(k => last[k] !== null && last[k] !== undefined);
    if (hasOpt) {
        $('optionalFields').classList.add('active');
        $('toggleOptional').innerHTML = `${iconHtml('minus')}<span>Weniger Parameter</span>`;
    }
    toast('Werte übernommen', 'success', 1500);
}
