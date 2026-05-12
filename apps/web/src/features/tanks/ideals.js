import { $ } from '../../core/dom.js';
import { PARAM_KEYS, PARAM_META, PROFILES } from '../../core/constants.js';
import { deepClone } from '../../core/utils.js';
import { activeTank, tankIdeal, saveState } from '../../core/state.js';
import { toast } from '../../ui/toast.js';
import { openModal } from '../../ui/modal.js';
import { renderTankList } from './index.js';
import { renderDashboard } from '../dashboard/index.js';
import { renderAssessment } from '../measurements/assessment.js';
import { renderChart } from '../charts/index.js';
import { refreshAll } from '../../core/refresh.js';

let idealUpdateTimer = null;

export function renderIdealEditor() {
    const tank = activeTank();
    const ideal = tankIdeal(tank);
    const wrap = $('idealEditor');
    wrap.innerHTML = '';

    PARAM_KEYS.forEach(key => {
        const meta = PARAM_META[key];
        const range = ideal[key];
        const row = document.createElement('div');
        row.className = 'ideal-row';
        row.innerHTML = `
            <div class="ideal-name">${meta.icon} ${meta.name} <span style="color:var(--text-muted);font-weight:500;">(${meta.unit || '–'})</span></div>
            <div class="ideal-inputs">
                <div>
                    <label for="ideal-${key}-min">Min</label>
                    <input type="number" id="ideal-${key}-min" step="${meta.step}" value="${range.min}">
                </div>
                <div>
                    <label for="ideal-${key}-max">Max</label>
                    <input type="number" id="ideal-${key}-max" step="${meta.step}" value="${range.max}">
                </div>
            </div>
        `;
        wrap.appendChild(row);

        ['min', 'max'].forEach(bound => {
            const inp = $(`ideal-${key}-${bound}`);
            inp.addEventListener('change', () => updateIdealValue(key, bound, inp.value));
        });
    });
}

function updateIdealValue(key, bound, raw) {
    const v = parseFloat(raw);
    if (isNaN(v)) return;
    const tank = activeTank();
    if (tank.profile !== 'custom') {
        tank.ideal = deepClone(PROFILES[tank.profile].ranges);
        tank.profile = 'custom';
    }
    tank.ideal[key][bound] = v;
    saveState();
    clearTimeout(idealUpdateTimer);
    idealUpdateTimer = setTimeout(() => {
        renderTankList();
        renderDashboard();
        renderAssessment();
        renderChart();
    }, 300);
    toast('Idealwert aktualisiert', 'success', 1200);
}

export function resetIdeal() {
    const tank = activeTank();
    openModal({
        title: 'Idealwerte zurücksetzen?',
        body: 'Wähle ein Profil als Ausgangspunkt:',
        customHTML: `<select id="resetProfile" style="width:100%;padding:0.85rem;">
            <option value="freshwater">Süßwasser</option>
            <option value="saltwater">Meerwasser</option>
            <option value="brackish">Brackwasser</option>
        </select>`,
        confirmText: 'Zurücksetzen',
        onConfirm: () => {
            const p = $('resetProfile').value;
            tank.profile = p;
            tank.ideal = null;
            saveState();
            refreshAll();
            toast('Idealwerte zurückgesetzt', 'success');
        }
    });
}
