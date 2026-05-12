import { $ } from '../../core/dom.js';
import { PARAM_KEYS } from '../../core/constants.js';
import { formatDate, formatTag } from '../../core/utils.js';
import { activeTank, tankIdeal } from '../../core/state.js';
import { iconHtml } from '../../ui/icons.js';

let visibleLogCount = 20;

export function resetLogPagination() {
    visibleLogCount = 20;
}

export function loadMoreLogEntries() {
    visibleLogCount += 20;
    renderLog();
}

export function renderLog() {
    const tank = activeTank();
    const list = $('logList');
    const search = $('searchLog').value.trim().toLowerCase();
    const filterStatus = $('filterStatus').value;
    const ideal = tankIdeal(tank);

    let filtered = tank.entries.slice();

    if (filterStatus === 'wc') {
        filtered = filtered.filter(e => e.type === 'wc');
    } else if (filterStatus === 'warn') {
        filtered = filtered.filter(e => e.type !== 'wc' && entryStatus(e, ideal) !== 'ok');
    } else if (filterStatus === 'err') {
        filtered = filtered.filter(e => e.type !== 'wc' && entryStatus(e, ideal) === 'err');
    }

    if (search) {
        filtered = filtered.filter(e => (e.notes || '').toLowerCase().includes(search));
    }

    $('logCount').textContent = filtered.length;

    if (!filtered.length) {
        list.innerHTML = `<div class="empty-state">
            <span class="empty-icon">${iconHtml('aquarium')}</span>
            <p>${tank.entries.length === 0 ? 'Noch keine Einträge vorhanden.<br>Starte deine erste Messung!' : 'Keine Einträge mit diesen Filtern.'}</p>
        </div>`;
        $('loadMoreBtn').hidden = true;
        return;
    }

    const visible = filtered.slice(0, visibleLogCount);
    list.innerHTML = '';
    visible.forEach(entry => list.appendChild(renderLogItem(entry, ideal)));

    $('loadMoreBtn').hidden = filtered.length <= visibleLogCount;
}

function entryStatus(entry, ideal) {
    if (entry.type === 'wc') return 'ok';
    let status = 'ok';
    for (const key of PARAM_KEYS) {
        const val = entry[key];
        if (val === null || val === undefined) continue;
        const range = ideal[key];
        if (val >= range.min && val <= range.max) continue;
        const dist = val < range.min
            ? (range.min > 0 ? (range.min - val) / range.min : 1)
            : (range.max > 0 ? (val - range.max) / range.max : 1);
        if (dist > 0.15) return 'err';
        if (status === 'ok') status = 'warn';
    }
    return status;
}

function renderLogItem(entry, ideal) {
    const item = document.createElement('div');
    item.className = 'log-item';
    const isWc = entry.type === 'wc';
    const isStock = entry.type === 'stock';
    if (isWc) item.classList.add('is-wc');
    if (isStock) item.classList.add('is-stock');

    const dateStr = formatDate(entry.date);

    const header = document.createElement('div');
    header.className = 'log-header';
    const date = document.createElement('span');
    date.className = 'log-date';
    let badge = '';
    if (isWc) badge = ` <span class="log-wc-badge">${iconHtml('water')}<span>Wasserwechsel</span></span>`;
    if (isStock) badge = ` <span class="log-wc-badge">${iconHtml('animal')}<span>Besatz</span></span>`;
    date.innerHTML = `${iconHtml('calendar')}<span>${dateStr}</span>` + badge;
    header.appendChild(date);

    const actions = document.createElement('div');
    actions.className = 'log-actions';
    if (!isWc) {
        const editBtn = document.createElement('button');
        editBtn.className = 'btn-edit';
        editBtn.dataset.id = entry.id;
        editBtn.textContent = 'Bearbeiten';
        actions.appendChild(editBtn);
    }
    const delBtn = document.createElement('button');
    delBtn.className = 'btn-delete';
    delBtn.dataset.id = entry.id;
    delBtn.textContent = 'Löschen';
    actions.appendChild(delBtn);
    header.appendChild(actions);

    item.appendChild(header);

    const values = document.createElement('div');
    values.className = 'log-values';
    if (isWc) {
        const tag = document.createElement('span');
        tag.innerHTML = `${iconHtml('water')}<span>${entry.wcPercent || '–'}% gewechselt</span>`;
        values.appendChild(tag);
    } else if (isStock) {
        const tag = document.createElement('span');
        const stockIcon = entry.count > 0 ? 'add' : 'minus';
        tag.innerHTML = `${iconHtml(stockIcon)}<span>${Math.abs(entry.count)}× ${entry.species}</span>`;
        values.appendChild(tag);
    } else {
        PARAM_KEYS.forEach(key => {
            if (entry[key] === null || entry[key] === undefined) return;
            const range = ideal[key];
            const inIdeal = entry[key] >= range.min && entry[key] <= range.max;
            const tag = document.createElement('span');
            if (!inIdeal) tag.style.borderColor = 'rgba(239, 71, 111, 0.4)';
            tag.textContent = formatTag(key, entry[key]);
            values.appendChild(tag);
        });
    }
    item.appendChild(values);

    if (entry.notes) {
        const notes = document.createElement('div');
        notes.className = 'log-notes';
        notes.textContent = entry.notes;
        item.appendChild(notes);
    }

    return item;
}
