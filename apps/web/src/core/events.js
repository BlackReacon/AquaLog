import { $, qs, qsa } from './dom.js';
import { PARAM_KEYS } from './constants.js';
import { getState, activeTank, saveState } from './state.js';
import { toggleTheme } from './theme.js';
import { switchTab } from './router.js';
import { refreshAll } from './refresh.js';
import { closeModal, bindModalKeyboard } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { startTutorial } from '../features/tutorial/index.js';
import {
    addTank, renameTank, removeTank, changeTankProfile, clearCurrentTank
} from '../features/tanks/index.js';
import { resetIdeal } from '../features/tanks/ideals.js';
import { handleSubmit, clearEditState, prefillFromLast, startEdit } from '../features/measurements/form.js';
import { validateField, clearFieldError } from '../features/measurements/validation.js';
import { logWaterChange, renderWaterChange } from '../features/measurements/water-change.js';
import { logStock } from '../features/measurements/stock.js';
import { requestDelete } from '../features/measurements/delete.js';
import { renderLog, loadMoreLogEntries } from '../features/measurements/log.js';
import { renderChart } from '../features/charts/index.js';
import { handleExport, handleImport } from '../features/data-io/index.js';
import { bindAuthStatusUI } from '../ui/auth-modal.js';
import { isLoggedIn, onSessionChange, importLocalState } from '../core/session.js';
import { ApiError } from '../core/api.js';
import { iconHtml } from '../ui/icons.js';

export function bindEvents() {
    $('themeToggle').addEventListener('click', toggleTheme);
    $('tutorialBtn').addEventListener('click', () => startTutorial());

    // Tabs
    qsa('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    qsa('[data-tab-target]').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tabTarget));
    });

    // FAB
    $('fab').addEventListener('click', () => {
        clearEditState();
        switchTab('entry');
        $('date').focus();
    });

    // Tank-Switch
    $('tankSelect').addEventListener('change', e => {
        const state = getState();
        state.activeTankId = e.target.value;
        saveState();
        refreshAll();
    });

    // Form
    $('aqForm').addEventListener('submit', handleSubmit);
    $('cancelEdit').addEventListener('click', () => {
        clearEditState();
        switchTab('overview');
    });
    $('toggleOptional').addEventListener('click', () => {
        const ofld = $('optionalFields');
        const trig = $('toggleOptional');
        const open = ofld.classList.toggle('active');
        trig.innerHTML = open
            ? `${iconHtml('minus')}<span>Weniger Parameter</span>`
            : `${iconHtml('add')}<span>Mehr Parameter (GH, NO₂, NO₃…)</span>`;
    });
    $('prefillLast').addEventListener('click', prefillFromLast);

    // Validation on blur
    PARAM_KEYS.forEach(k => {
        const el = $(k);
        if (el) el.addEventListener('blur', () => validateField(k));
        if (el) el.addEventListener('input', () => clearFieldError(k));
    });

    // Import / Export
    $('importFile').addEventListener('change', handleImport);
    $('exportBtn2').addEventListener('click', handleExport);
    $('importBtn2').addEventListener('click', () => $('importFile').click());

    // Onboarding
    $('onboardingStart').addEventListener('click', () => {
        switchTab('entry');
        $('date').focus();
    });

    // Water change tracking
    $('logWaterChangeBtn').addEventListener('click', logWaterChange);
    $('logStockBtn').addEventListener('click', logStock);

    // Tank management
    $('addTankBtn').addEventListener('click', addTank);

    // Ideal editor reset
    $('resetIdealBtn').addEventListener('click', resetIdeal);

    // WC Interval input
    $('wcIntervalInput').addEventListener('change', e => {
        const v = Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 7));
        activeTank().wcInterval = v;
        e.target.value = v;
        saveState();
        renderWaterChange();
    });

    // Clear current tank
    $('clearTankBtn').addEventListener('click', clearCurrentTank);

    // Chart controls
    $('chartParam').addEventListener('change', e => {
        const state = getState();
        state.ui.chartParam = e.target.value;
        saveState();
        renderChart();
    });
    $('chartRange').addEventListener('change', e => {
        const state = getState();
        state.ui.chartRange = e.target.value;
        saveState();
        renderChart();
    });

    // Log filters
    $('searchLog').addEventListener('input', renderLog);
    $('filterStatus').addEventListener('change', renderLog);
    $('loadMoreBtn').addEventListener('click', loadMoreLogEntries);

    // Log list (delegation)
    $('logList').addEventListener('click', e => {
        const del = e.target.closest('.btn-delete');
        const edit = e.target.closest('.btn-edit');
        if (del) requestDelete(del.dataset.id);
        if (edit) startEdit(edit.dataset.id);
    });

    // Tank list (delegation)
    $('tankList').addEventListener('click', e => {
        const rename = e.target.closest('[data-action="rename"]');
        const remove = e.target.closest('[data-action="remove"]');
        const profile = e.target.closest('[data-action="profile"]');
        if (rename) renameTank(rename.dataset.id);
        if (remove) removeTank(remove.dataset.id);
        if (profile) changeTankProfile(profile.dataset.id);
    });

    // Cloud-Sync (Settings-Tab)
    bindAuthStatusUI({
        statusEl: $('cloudStatus'),
        loginBtn: $('cloudLoginBtn'),
        registerBtn: $('cloudRegisterBtn'),
        logoutBtn: $('cloudLogoutBtn')
    });
    bindMigrateButton();
}

function bindMigrateButton() {
    const btn = $('cloudMigrateBtn');
    if (!btn) return;
    function refreshVisibility() {
        btn.hidden = !isLoggedIn();
    }
    refreshVisibility();
    onSessionChange(refreshVisibility);

    btn.addEventListener('click', async () => {
        if (!isLoggedIn()) return;
        const state = getState();
        const total = state.tanks.reduce((n, t) => n + t.entries.length, 0);
        if (!total) {
            toast('Keine lokalen Daten vorhanden.', 'info');
            return;
        }

        // Sicherheit zuerst: lokales JSON-Backup als Download
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement('a'), {
            href: url,
            download: `aqualog_pre-migration_${new Date().toISOString().slice(0, 10)}.json`
        });
        a.click();
        URL.revokeObjectURL(url);

        btn.disabled = true;
        try {
            const result = await importLocalState(state);
            const s = result.summary;
            toast(`Übertragen: ${s.tanks} Becken, ${s.measurements} Messungen, ${s.waterChanges} Wasserwechsel, ${s.stockEvents} Besatz-Einträge`, 'success', 6000);
        } catch (err) {
            if (err instanceof ApiError) {
                toast(`Übernahme fehlgeschlagen: ${err.message}`, 'error', 6000);
            } else {
                toast('Verbindung zum Server fehlgeschlagen.', 'error');
            }
        } finally {
            btn.disabled = false;
        }
    });
}
