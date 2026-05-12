import { $ } from '../../core/dom.js';
import { PARAM_KEYS, PARAM_META } from '../../core/constants.js';
import { activeTank, tankIdeal } from '../../core/state.js';
import { iconHtml } from '../../ui/icons.js';

export function renderAssessment() {
    const panel = $('assessment');
    const tank = activeTank();
    const measurements = tank.entries.filter(e => e.type !== 'wc');
    if (!measurements.length) { panel.hidden = true; return; }

    panel.hidden = false;
    const latest = measurements[0];
    const ideal = tankIdeal(tank);
    const results = [];

    PARAM_KEYS.forEach(key => {
        const val = latest[key];
        if (val === null || val === undefined) return;
        const range = ideal[key];
        const meta = PARAM_META[key];

        let status, label, pct;
        if (val >= range.min && val <= range.max) {
            status = 'ok'; label = 'Optimal'; pct = 100;
        } else {
            let dist;
            if (val < range.min) dist = range.min > 0 ? (range.min - val) / range.min : 1;
            else dist = range.max > 0 ? (val - range.max) / range.max : 1;
            if (dist <= 0.15) {
                status = 'warn';
                label = val < range.min ? 'Etwas niedrig' : 'Etwas hoch';
                pct = 70;
            } else {
                status = 'err';
                label = val < range.min ? 'Zu niedrig!' : 'Zu hoch!';
                pct = 35;
            }
        }
        results.push({ key, val, status, label, pct, ...meta });
    });

    const hasErr = results.some(r => r.status === 'err');
    const hasWarn = results.some(r => r.status === 'warn');
    let grade, gIcon, gTitle, gDesc;
    if (hasErr)       { grade = 'err';  gIcon = 'warning'; gTitle = 'Achtung – Handlungsbedarf'; gDesc = 'Ein oder mehrere Werte liegen deutlich außerhalb des Idealbereichs.'; }
    else if (hasWarn) { grade = 'warn'; gIcon = 'info';    gTitle = 'Leicht auffällig';           gDesc = 'Einige Werte weichen leicht ab. Beobachte die Entwicklung.'; }
    else              { grade = 'ok';   gIcon = 'check';   gTitle = 'Alles im grünen Bereich!';   gDesc = 'Deine Wasserwerte sind optimal für deine Aquarienbewohner.'; }

    panel.querySelector('.assessment-header').className = `assessment-header grade-${grade}`;
    $('overallIcon').innerHTML = iconHtml(gIcon);
    $('overallTitle').textContent = gTitle;
    $('overallDesc').textContent = gDesc;

    const details = $('assessmentDetails');
    details.innerHTML = '';
    results.forEach(r => {
        const row = document.createElement('div');
        row.className = 'assess-row';
        row.innerHTML = `
            <span class="assess-icon">${iconHtml(r.icon)}</span>
            <span class="assess-name">${r.name}</span>
            <span class="assess-value">${r.val} ${r.unit || ''}</span>
            <div class="assess-bar-wrap"><div class="assess-bar ${r.status}" style="width: ${r.pct}%"></div></div>
            <span class="assess-label ${r.status}">${r.label}</span>
        `;
        details.appendChild(row);
    });
}
