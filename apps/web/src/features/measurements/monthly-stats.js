import { $ } from '../../core/dom.js';
import { PARAM_KEYS, PARAM_META } from '../../core/constants.js';
import { activeTank } from '../../core/state.js';

export function renderMonthlyStats() {
    const tank = activeTank();
    const measurements = tank.entries.filter(e => e.type !== 'wc');
    const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
    const recent = measurements.filter(e => new Date(e.date).getTime() >= cutoff);
    const card = $('monthlyStats');
    if (recent.length < 2) { card.hidden = true; return; }
    card.hidden = false;

    const grid = $('monthlyStatsGrid');
    grid.innerHTML = '';

    PARAM_KEYS.forEach(key => {
        const vals = recent.map(e => e[key]).filter(v => v !== null && v !== undefined);
        if (vals.length < 2) return;
        const meta = PARAM_META[key];
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
        const dec = meta.step >= 1 ? 0 : (meta.step >= 0.1 ? 1 : 2);

        const item = document.createElement('div');
        item.className = 'monthly-item';
        item.innerHTML = `
            <div class="ms-name">${meta.icon} ${meta.name}</div>
            <div class="ms-row"><span>Ø</span><strong>${avg.toFixed(dec)}${meta.unit ? ' ' + meta.unit : ''}</strong></div>
            <div class="ms-row"><span>Min</span><strong>${min}</strong></div>
            <div class="ms-row"><span>Max</span><strong>${max}</strong></div>
        `;
        grid.appendChild(item);
    });

    if (!grid.children.length) card.hidden = true;
}
