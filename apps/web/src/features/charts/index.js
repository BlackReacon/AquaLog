import { $ } from '../../core/dom.js';
import { PARAM_META } from '../../core/constants.js';
import { formatDate, hexToRgba } from '../../core/utils.js';
import { getState, activeTank, tankIdeal } from '../../core/state.js';

let chart = null;

export function hasChart() {
    return chart !== null;
}

export function destroyChart() {
    if (chart) { chart.destroy(); chart = null; }
}

export function renderChart() {
    if (typeof Chart === 'undefined') return;
    const state = getState();
    const tank = activeTank();
    const param = state.ui.chartParam;
    const range = parseInt(state.ui.chartRange, 10);

    const measurements = tank.entries.filter(e => e.type !== 'wc' && e[param] !== null && e[param] !== undefined);
    const cutoff = range > 0 ? Date.now() - range * 24 * 3600 * 1000 : 0;
    const filtered = range > 0 ? measurements.filter(e => new Date(e.date).getTime() >= cutoff) : measurements;
    const ordered = filtered.slice().sort((a, b) => new Date(a.date) - new Date(b.date));

    const empty = $('chartEmpty');
    const canvas = $('historyChart');

    if (ordered.length < 2) {
        destroyChart();
        canvas.style.display = 'none';
        empty.hidden = false;
        return;
    }
    canvas.style.display = '';
    empty.hidden = true;

    const labels = ordered.map(e => formatDate(e.date));
    const data = ordered.map(e => e[param]);
    const ideal = tankIdeal(tank)[param];

    const styles = getComputedStyle(document.body);
    const textColor = styles.getPropertyValue('--text').trim() || '#fff';
    const gridColor = styles.getPropertyValue('--card-border').trim() || 'rgba(255,255,255,0.1)';
    const primary = styles.getPropertyValue('--primary').trim() || '#00b4d8';
    const success = styles.getPropertyValue('--success').trim() || '#06d6a0';
    const danger = styles.getPropertyValue('--danger').trim() || '#ef476f';

    const meta = PARAM_META[param];
    const latestValue = data[data.length - 1];
    canvas.setAttribute('aria-label', `Verlaufsgraph für ${meta.name}. ${ordered.length} Messwerte. Letzter Wert: ${latestValue}${meta.unit ? ' ' + meta.unit : ''}.`);

    destroyChart();
    chart = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
            labels,
            datasets: [
                {
                    label: `${meta.name}${meta.unit ? ' (' + meta.unit + ')' : ''}`,
                    data,
                    borderColor: primary,
                    backgroundColor: hexToRgba(primary, 0.15),
                    borderWidth: 2.5,
                    tension: 0.3,
                    fill: true,
                    pointBackgroundColor: data.map(v => {
                        if (v >= ideal.min && v <= ideal.max) return success;
                        return danger;
                    }),
                    pointBorderColor: 'white',
                    pointRadius: 4,
                    pointHoverRadius: 6
                },
                {
                    label: 'Ideal Min',
                    data: labels.map(() => ideal.min),
                    borderColor: hexToRgba(success, 0.5),
                    borderDash: [4, 4],
                    borderWidth: 1.5,
                    pointRadius: 0,
                    fill: false
                },
                {
                    label: 'Ideal Max',
                    data: labels.map(() => ideal.max),
                    borderColor: hexToRgba(success, 0.5),
                    borderDash: [4, 4],
                    borderWidth: 1.5,
                    pointRadius: 0,
                    fill: false
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { labels: { color: textColor, font: { family: 'Inter' } } },
                tooltip: {
                    backgroundColor: 'rgba(2, 6, 23, 0.92)',
                    titleColor: '#fff',
                    bodyColor: '#fff',
                    borderColor: gridColor,
                    borderWidth: 1
                }
            },
            scales: {
                x: {
                    ticks: { color: textColor, font: { family: 'Inter', size: 11 } },
                    grid: { color: gridColor }
                },
                y: {
                    ticks: { color: textColor, font: { family: 'Inter', size: 11 } },
                    grid: { color: gridColor }
                }
            }
        }
    });
}
