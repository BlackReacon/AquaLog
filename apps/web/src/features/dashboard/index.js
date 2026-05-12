import { $ } from '../../core/dom.js';
import { PARAM_KEYS, PARAM_META } from '../../core/constants.js';
import { formatDate } from '../../core/utils.js';
import { activeTank, tankIdeal } from '../../core/state.js';
import { iconHtml } from '../../ui/icons.js';

export function renderDashboard() {
    const tank = activeTank();
    const measurements = tank.entries.filter(e => e.type !== 'wc');
    const grid = $('statsGrid');
    const lastUpdate = $('lastUpdate');

    if (!measurements.length) {
        grid.innerHTML = '';
        lastUpdate.textContent = '';
        return;
    }

    const cur = measurements[0];
    const prev = measurements[1] || null;
    const ideal = tankIdeal(tank);

    const present = PARAM_KEYS.filter(k => cur[k] !== null && cur[k] !== undefined);
    const tiles = present.length >= 3 ? present : ['temp', 'ph', 'kh'];

    grid.innerHTML = '';
    tiles.forEach(key => {
        const meta = PARAM_META[key];
        const val = cur[key];
        const prevVal = prev ? prev[key] : null;
        const range = ideal[key];

        let statusCls = '';
        if (val !== null && val !== undefined && range) {
            if (val >= range.min && val <= range.max) statusCls = ' status-ok';
            else if (val < range.min * 0.85 || val > range.max * 1.15) statusCls = ' status-err';
            else statusCls = ' status-warn';
        }

        let trendHtml = '';
        if (val !== null && val !== undefined && prevVal !== null && prevVal !== undefined) {
            if (val > prevVal) trendHtml = '<span class="trend-up">▲</span>';
            else if (val < prevVal) trendHtml = '<span class="trend-down">▼</span>';
            else trendHtml = '<span class="trend-stable">●</span>';
        }

        const tile = document.createElement('div');
        tile.className = 'stat-item' + statusCls;
        tile.innerHTML = `
            <span class="label icon-with-text">${iconHtml(meta.icon)}<span>${meta.name}</span></span>
            <span class="value">${val !== null && val !== undefined ? val : '--'}</span>${meta.unit ? `<span class="unit">${meta.unit}</span>` : ''}
            <div class="trend">${trendHtml}</div>
        `;
        grid.appendChild(tile);
    });

    lastUpdate.textContent = `Zuletzt: ${formatDate(cur.date)}`;
}
