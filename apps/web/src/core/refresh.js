import { $ } from './dom.js';
import { activeTank, profileLabel } from './state.js';
import { getState } from './state.js';
import { todayISO } from './utils.js';
import { renderTankSelect, renderTankList } from '../features/tanks/index.js';
import { renderIdealEditor } from '../features/tanks/ideals.js';
import { renderOnboarding } from '../features/dashboard/onboarding.js';
import { renderDashboard } from '../features/dashboard/index.js';
import { renderAssessment } from '../features/measurements/assessment.js';
import { renderWaterChange } from '../features/measurements/water-change.js';
import { renderMonthlyStats } from '../features/measurements/monthly-stats.js';
import { renderLog, resetLogPagination } from '../features/measurements/log.js';
import { renderChart } from '../features/charts/index.js';
import { renderReminderWidget, renderPushBanner } from '../features/reminders/index.js';

export function refreshAll() {
    const state = getState();
    renderShellSummary();
    renderTankSelect();
    renderTankList();
    renderIdealEditor();
    $('idealTankName').textContent = activeTank().name;
    $('wcIntervalInput').value = activeTank().wcInterval;
    $('chartParam').value = state.ui.chartParam;
    $('chartRange').value = state.ui.chartRange;
    renderOnboarding();
    renderDashboard();
    renderAssessment();
    renderWaterChange();
    renderMonthlyStats();
    renderReminderWidget();
    renderPushBanner();
    resetLogPagination();
    renderLog();
    renderChart();
    if (!$('date').value) $('date').value = todayISO();
}

function renderShellSummary() {
    const tank = activeTank();
    const nameEl = $('shellTankName');
    const metaEl = $('shellTankMeta');
    const stockEl = $('quickStockCount');

    if (nameEl) nameEl.textContent = tank.name;
    if (metaEl) {
        const measurements = tank.entries.filter(e => e.type !== 'wc' && e.type !== 'stock').length;
        metaEl.textContent = `${profileLabel(tank.profile)} · ${measurements} Messungen`;
    }
    if (stockEl) {
        const count = tank.entries
            .filter(e => e.type === 'stock')
            .reduce((sum, e) => sum + (Number(e.count) || 0), 0);
        stockEl.textContent = `${Math.max(0, count)} Tiere`;
    }
}
