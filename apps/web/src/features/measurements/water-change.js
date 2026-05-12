import { $ } from '../../core/dom.js';
import { todayISO, formatDate, daysSince, sortEntries } from '../../core/utils.js';
import { activeTank, saveState } from '../../core/state.js';
import { toast } from '../../ui/toast.js';
import { openModal } from '../../ui/modal.js';
import { renderOnboarding } from '../dashboard/onboarding.js';
import { renderLog } from './log.js';

export function renderWaterChange() {
    const tank = activeTank();
    const last = tank.entries.find(e => e.type === 'wc');
    const interval = tank.wcInterval || 7;
    $('wcInterval').textContent = interval;
    const lastEl = $('wcLast');
    const agoEl = $('wcAgo');
    const wrap = $('wcProgressWrap');
    const bar = $('wcProgress');

    if (!last) {
        lastEl.textContent = 'Noch nie';
        agoEl.textContent = '';
        wrap.hidden = true;
        return;
    }

    const days = daysSince(last.date);
    lastEl.textContent = formatDate(last.date) + (last.wcPercent ? ` · ${last.wcPercent}%` : '');
    agoEl.textContent = days === 0 ? 'heute' : `vor ${days} ${days === 1 ? 'Tag' : 'Tagen'}`;
    const pct = Math.min(100, (days / interval) * 100);
    wrap.hidden = false;
    bar.style.width = pct + '%';
    bar.className = 'wc-progress';
    if (days >= interval) bar.classList.add('err');
    else if (days >= interval * 0.85) bar.classList.add('warn');
}

export function logWaterChange() {
    openModal({
        title: 'Wasserwechsel eintragen',
        body: 'Wie viel Prozent Wasser wurden gewechselt?',
        customHTML: `
            <label for="wcPercentInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Prozent gewechselt</label>
            <input type="number" id="wcPercentInput" value="30" min="1" max="100" step="1" style="width:100%;margin-bottom:0.6rem;">
            <label for="wcDateInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Datum</label>
            <input type="date" id="wcDateInput" value="${todayISO()}" style="width:100%;">
        `,
        confirmText: 'Eintragen',
        onConfirm: () => {
            const pct = parseInt($('wcPercentInput').value, 10);
            const date = $('wcDateInput').value || todayISO();
            if (isNaN(pct) || pct < 1 || pct > 100) {
                toast('Prozentwert zwischen 1 und 100 angeben.', 'error');
                return false;
            }
            const tank = activeTank();
            tank.entries.unshift({
                id: 'e-' + Date.now(),
                type: 'wc',
                date,
                wcPercent: pct,
                notes: '',
                timestamp: Date.now()
            });
            sortEntries(tank);
            saveState();
            renderOnboarding();
            renderWaterChange();
            renderLog();
            toast(`Wasserwechsel (${pct}%) eingetragen`, 'success');
        }
    });
}
