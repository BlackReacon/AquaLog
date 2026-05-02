document.addEventListener('DOMContentLoaded', () => {
    // =====================
    //  CONFIG / CONSTANTS
    // =====================
    const STORAGE_KEY = 'aqualog_state_v2';
    const LEGACY_KEY  = 'aqualog_entries';
    const THEME_KEY   = 'theme';
    const PARAM_META = {
        temp: { name: 'Temp',  unit: '°C',   icon: '🌡️', step: 0.1  },
        ph:   { name: 'pH',    unit: '',     icon: '🧪', step: 0.1  },
        kh:   { name: 'KH',    unit: '°dH',  icon: '💎', step: 0.5  },
        gh:   { name: 'GH',    unit: '°dH',  icon: '💎', step: 0.5  },
        no2:  { name: 'NO₂',   unit: 'mg/l', icon: '🦠', step: 0.01 },
        no3:  { name: 'NO₃',   unit: 'mg/l', icon: '🌿', step: 1    },
        nh4:  { name: 'NH₄',   unit: 'mg/l', icon: '⚠️', step: 0.01 },
        co2:  { name: 'CO₂',   unit: 'mg/l', icon: '💨', step: 1    }
    };
    const PARAM_KEYS = Object.keys(PARAM_META);

    // Sane absolute bounds for input validation (per parameter)
    const HARD_LIMITS = {
        temp: { min: 0,    max: 50  },
        ph:   { min: 0,    max: 14  },
        kh:   { min: 0,    max: 40  },
        gh:   { min: 0,    max: 50  },
        no2:  { min: 0,    max: 10  },
        no3:  { min: 0,    max: 500 },
        nh4:  { min: 0,    max: 10  },
        co2:  { min: 0,    max: 100 }
    };

    const PROFILES = {
        freshwater: {
            label: 'Süßwasser',
            ranges: {
                temp: { min: 24,   max: 26   },
                ph:   { min: 6.5,  max: 7.5  },
                kh:   { min: 4,    max: 8    },
                gh:   { min: 6,    max: 16   },
                no2:  { min: 0,    max: 0.1  },
                no3:  { min: 0,    max: 25   },
                nh4:  { min: 0,    max: 0.05 },
                co2:  { min: 15,   max: 35   }
            }
        },
        saltwater: {
            label: 'Meerwasser',
            ranges: {
                temp: { min: 24,   max: 26   },
                ph:   { min: 8.0,  max: 8.4  },
                kh:   { min: 8,    max: 12   },
                gh:   { min: 7,    max: 12   },
                no2:  { min: 0,    max: 0.05 },
                no3:  { min: 0,    max: 10   },
                nh4:  { min: 0,    max: 0.05 },
                co2:  { min: 0,    max: 5    }
            }
        },
        brackish: {
            label: 'Brackwasser',
            ranges: {
                temp: { min: 24,   max: 28   },
                ph:   { min: 7.5,  max: 8.2  },
                kh:   { min: 6,    max: 10   },
                gh:   { min: 8,    max: 15   },
                no2:  { min: 0,    max: 0.1  },
                no3:  { min: 0,    max: 20   },
                nh4:  { min: 0,    max: 0.05 },
                co2:  { min: 0,    max: 10   }
            }
        },
        custom: {
            label: 'Benutzerdefiniert',
            ranges: null  // wird beim Erstellen kopiert
        }
    };

    // =====================
    //  STATE
    // =====================
    let state = loadState();
    let chart = null;
    let pendingDelete = null;
    let deleteTimeout = null;
    let visibleLogCount = 20;

    // =====================
    //  DOM HELPERS
    // =====================
    const $ = id => document.getElementById(id);
    const qs = (sel, root = document) => root.querySelector(sel);
    const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

    // =====================
    //  INIT
    // =====================
    initTheme();
    registerSW();
    bindEvents();
    refreshAll();

    // =====================
    //  THEME
    // =====================
    function initTheme() {
        if ((localStorage.getItem(THEME_KEY) || 'dark') === 'light') {
            document.body.classList.add('light-mode');
        }
    }

    function toggleTheme() {
        document.body.classList.toggle('light-mode');
        const isLight = document.body.classList.contains('light-mode');
        localStorage.setItem(THEME_KEY, isLight ? 'light' : 'dark');
        if (chart) renderChart();
    }

    // =====================
    //  PWA
    // =====================
    function registerSW() {
        if (!('serviceWorker' in navigator)) return;
        if (location.protocol === 'file:') return;
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('src/sw.js', { scope: '/' }).catch(() => { /* no-op */ });
        });
    }

    // =====================
    //  STATE LOAD / SAVE / MIGRATE
    // =====================
    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.version === 2 && Array.isArray(parsed.tanks)) {
                    return parsed;
                }
            }
        } catch { /* fallthrough */ }

        // Migration from legacy single-tank entries
        let legacyEntries = [];
        try {
            const legacy = localStorage.getItem(LEGACY_KEY);
            if (legacy) {
                const arr = JSON.parse(legacy);
                if (Array.isArray(arr)) {
                    legacyEntries = arr.map(e => ({ ...e, type: 'measurement' }));
                }
            }
        } catch { /* ignore */ }

        const firstTankId = 'tank-' + Date.now();
        return {
            version: 2,
            activeTankId: firstTankId,
            tanks: [
                makeTank(firstTankId, 'Mein Aquarium', 'freshwater', legacyEntries)
            ],
            ui: {
                chartParam: 'temp',
                chartRange: '30'
            }
        };
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {
            if (e.name === 'QuotaExceededError') {
                toast('Speicher voll! Bitte Daten exportieren und alte Einträge löschen.', 'error', 8000);
            }
        }
    }

    function makeTank(id, name, profile, entries = []) {
        return {
            id,
            name,
            profile,
            ideal: profile === 'custom' ? deepClone(PROFILES.freshwater.ranges) : null,
            wcInterval: 7,
            entries
        };
    }

    function deepClone(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    function activeTank() {
        if (!state.tanks || !state.tanks.length) {
            const id = 'tank-' + Date.now();
            const tank = makeTank(id, 'Mein Aquarium', 'freshwater');
            state.tanks = [tank];
            state.activeTankId = id;
            return tank;
        }
        let t = state.tanks.find(t => t.id === state.activeTankId) || state.tanks[0];
        state.activeTankId = t.id;
        return t;
    }

    function tankIdeal(tank) {
        if (tank.profile === 'custom' && tank.ideal) return tank.ideal;
        return PROFILES[tank.profile]?.ranges || PROFILES.freshwater.ranges;
    }

    function profileLabel(key) {
        return PROFILES[key]?.label || key;
    }

    // =====================
    //  EVENT BINDING
    // =====================
    function bindEvents() {
        $('themeToggle').addEventListener('click', toggleTheme);
        $('tutorialBtn').addEventListener('click', () => startTutorial());

        // Tabs
        qsa('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        });
        qs('.tab-nav').addEventListener('keydown', e => {
            const tabs = qsa('.tab-btn');
            const idx = tabs.findIndex(t => t === document.activeElement);
            if (idx === -1) return;
            if (e.key === 'ArrowRight') { e.preventDefault(); tabs[(idx + 1) % tabs.length].focus(); }
            if (e.key === 'ArrowLeft')  { e.preventDefault(); tabs[(idx - 1 + tabs.length) % tabs.length].focus(); }
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tabs[idx].click(); }
        });

        // FAB
        $('fab').addEventListener('click', () => {
            clearEditState();
            switchTab('entry');
            $('date').focus();
        });

        // Tank-Switch
        $('tankSelect').addEventListener('change', e => {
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
            trig.textContent = open ? '➖ Weniger Parameter' : '➕ Mehr Parameter (GH, NO₂, NO₃…)';
        });
        $('prefillLast').addEventListener('click', prefillFromLast);

        // Validation on blur
        PARAM_KEYS.forEach(k => {
            const el = $(k);
            if (el) el.addEventListener('blur', () => validateField(k));
            if (el) el.addEventListener('input', () => clearFieldError(k));
        });

        // Import / Export (only in Settings now)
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
            state.ui.chartParam = e.target.value;
            saveState();
            renderChart();
        });
        $('chartRange').addEventListener('change', e => {
            state.ui.chartRange = e.target.value;
            saveState();
            renderChart();
        });

        // Log filters
        $('searchLog').addEventListener('input', renderLog);
        $('filterStatus').addEventListener('change', renderLog);
        $('loadMoreBtn').addEventListener('click', () => {
            visibleLogCount += 20;
            renderLog();
        });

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

        // Modal close on backdrop
        $('modal').querySelector('.modal-backdrop').addEventListener('click', () => closeModal(false));
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && !$('modal').hidden) closeModal(false);
        });
    }

    // =====================
    //  TABS
    // =====================
    function switchTab(name, opts = {}) {
        qsa('.tab-btn').forEach(b => {
            const active = b.dataset.tab === name;
            b.classList.toggle('active', active);
            b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        qsa('.tab-panel').forEach(p => {
            p.classList.toggle('active', p.id === 'tab-' + name);
        });
        // FAB nur auf Übersicht/Verlauf zeigen, im Tutorial verstecken
        const showFab = (name === 'overview' || name === 'history') && !tutorialActive;
        $('fab').classList.toggle('hidden', !showFab);

        // Beim Wechsel zu History → Chart neu zeichnen (Canvas-Sizing)
        if (name === 'history') setTimeout(renderChart, 50);

        if (!opts.noScroll) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    // =====================
    //  REFRESH ALL
    // =====================
    function refreshAll() {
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
        visibleLogCount = 20;
        renderLog();
        renderChart();
        if (!$('date').value) $('date').value = todayISO();
    }

    // =====================
    //  TANK SELECT / LIST
    // =====================
    function renderTankSelect() {
        const sel = $('tankSelect');
        sel.innerHTML = '';
        state.tanks.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t.id;
            opt.textContent = t.name;
            sel.appendChild(opt);
        });
        sel.value = state.activeTankId;
    }

    function countStock(tank) {
        return tank.entries
            .filter(e => e.type === 'stock')
            .reduce((sum, e) => sum + (e.count || 0), 0);
    }

    function renderTankList() {
        const list = $('tankList');
        list.innerHTML = '';
        state.tanks.forEach(t => {
            const row = document.createElement('div');
            row.className = 'tank-row' + (t.id === state.activeTankId ? ' is-active' : '');

            const info = document.createElement('div');
            info.className = 'tank-row-info';
            const strong = document.createElement('strong');
            strong.textContent = t.name;
            const meta = document.createElement('span');
            meta.className = 'tank-meta';
            const fishCount = countStock(t);
            const fishInfo = fishCount > 0 ? ` · 🐟 ${fishCount} Fisch${fishCount !== 1 ? 'e' : ''}` : '';
            meta.textContent = `${profileLabel(t.profile)} · ${t.entries.length} Einträge${fishInfo}`;
            info.appendChild(strong);
            info.appendChild(meta);

            const actions = document.createElement('div');
            actions.className = 'tank-row-actions';
            actions.innerHTML = `
                <button data-action="profile" data-id="${t.id}" title="Profil ändern" aria-label="${escapeAttr(t.name)} – Profil ändern">🎯</button>
                <button data-action="rename"  data-id="${t.id}" title="Umbenennen"    aria-label="${escapeAttr(t.name)} – Umbenennen">✏️</button>
                <button data-action="remove"  data-id="${t.id}" title="Becken löschen" aria-label="${escapeAttr(t.name)} – Becken löschen">🗑️</button>
            `;

            row.appendChild(info);
            row.appendChild(actions);
            list.appendChild(row);
        });
    }

    function addTank() {
        const nameInput = $('newTankName');
        const profSel = $('newTankProfile');
        const name = nameInput.value.trim();
        if (!name) {
            toast('Bitte einen Namen für das Becken eingeben.', 'error');
            nameInput.focus();
            return;
        }
        const id = 'tank-' + Date.now();
        state.tanks.push(makeTank(id, name, profSel.value));
        state.activeTankId = id;
        saveState();
        nameInput.value = '';
        profSel.value = 'freshwater';
        toast(`Becken "${name}" erstellt 🐟`, 'success');
        refreshAll();
    }

    function renameTank(id) {
        const tank = state.tanks.find(t => t.id === id);
        if (!tank) return;
        openModal({
            title: 'Becken umbenennen',
            body: 'Wie soll das Becken heißen?',
            customHTML: `<label for="renameInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Neuer Name</label><input type="text" id="renameInput" value="${escapeAttr(tank.name)}" maxlength="50" style="width:100%;">`,
            confirmText: 'Speichern',
            onConfirm: () => {
                const v = $('renameInput').value.trim();
                if (!v) { toast('Name darf nicht leer sein.', 'error'); return false; }
                tank.name = v;
                saveState();
                refreshAll();
                toast('Becken umbenannt ✓', 'success');
            }
        });
    }

    function removeTank(id) {
        if (state.tanks.length === 1) {
            toast('Mindestens ein Becken muss bestehen bleiben.', 'warning');
            return;
        }
        const tank = state.tanks.find(t => t.id === id);
        if (!tank) return;
        openModal({
            title: 'Becken wirklich löschen?',
            body: `"${tank.name}" und alle ${tank.entries.length} Einträge werden unwiderruflich entfernt.`,
            confirmText: 'Löschen',
            confirmClass: 'btn-danger',
            onConfirm: () => {
                state.tanks = state.tanks.filter(t => t.id !== id);
                if (state.activeTankId === id) state.activeTankId = state.tanks[0].id;
                saveState();
                refreshAll();
                toast('Becken gelöscht 🗑️', 'success');
            }
        });
    }

    function changeTankProfile(id) {
        const tank = state.tanks.find(t => t.id === id);
        if (!tank) return;
        const opts = Object.entries(PROFILES).map(([k, v]) =>
            `<option value="${k}" ${k === tank.profile ? 'selected' : ''}>${v.label}</option>`
        ).join('');
        openModal({
            title: 'Profil ändern',
            body: `Idealwerte für "${tank.name}":`,
            customHTML: `<select id="profileInput" style="width:100%;padding:0.85rem;">${opts}</select>`,
            confirmText: 'Übernehmen',
            onConfirm: () => {
                const v = $('profileInput').value;
                tank.profile = v;
                if (v === 'custom' && !tank.ideal) {
                    tank.ideal = deepClone(PROFILES.freshwater.ranges);
                }
                saveState();
                refreshAll();
                toast('Profil aktualisiert ✓', 'success');
            }
        });
    }

    function clearCurrentTank() {
        const tank = activeTank();
        if (!tank.entries.length) {
            toast('Becken ist bereits leer.', 'info');
            return;
        }
        openModal({
            title: 'Becken-Daten löschen?',
            body: `Alle ${tank.entries.length} Einträge in "${tank.name}" werden unwiderruflich entfernt. Das Becken selbst bleibt bestehen.`,
            confirmText: 'Alle löschen',
            confirmClass: 'btn-danger',
            onConfirm: () => {
                tank.entries = [];
                saveState();
                refreshAll();
                toast('Alle Einträge gelöscht.', 'success');
            }
        });
    }

    // =====================
    //  IDEAL EDITOR
    // =====================
    function renderIdealEditor() {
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

    let idealUpdateTimer = null;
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
        toast('Idealwert aktualisiert ✓', 'success', 1200);
    }

    function resetIdeal() {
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
                toast('Idealwerte zurückgesetzt ✓', 'success');
            }
        });
    }

    // =====================
    //  ONBOARDING
    // =====================
    function renderOnboarding() {
        const totalEntries = state.tanks.reduce((n, t) => n + t.entries.length, 0);
        const onb = $('onboarding');
        const dash = $('dashboard');
        const wc = $('waterChangeCard');
        if (totalEntries === 0) {
            onb.hidden = false;
            dash.hidden = true;
            wc.hidden = true;
        } else {
            onb.hidden = true;
            dash.hidden = false;
            wc.hidden = false;
        }
    }

    // =====================
    //  DASHBOARD
    // =====================
    function renderDashboard() {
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
        // Falls weniger als 3, mindestens Temp/pH/KH zeigen (auch leer)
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
                <span class="label">${meta.icon} ${meta.name}</span>
                <span class="value">${val !== null && val !== undefined ? val : '--'}</span>${meta.unit ? `<span class="unit">${meta.unit}</span>` : ''}
                <div class="trend">${trendHtml}</div>
            `;
            grid.appendChild(tile);
        });

        lastUpdate.textContent = `Zuletzt: ${formatDate(cur.date)}`;
    }

    // =====================
    //  ASSESSMENT
    // =====================
    function renderAssessment() {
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
        if (hasErr)       { grade = 'err';  gIcon = '🔴'; gTitle = 'Achtung – Handlungsbedarf'; gDesc = 'Ein oder mehrere Werte liegen deutlich außerhalb des Idealbereichs.'; }
        else if (hasWarn) { grade = 'warn'; gIcon = '🟡'; gTitle = 'Leicht auffällig';           gDesc = 'Einige Werte weichen leicht ab. Beobachte die Entwicklung.'; }
        else              { grade = 'ok';   gIcon = '🟢'; gTitle = 'Alles im grünen Bereich!';   gDesc = 'Deine Wasserwerte sind optimal für deine Aquarienbewohner.'; }

        panel.querySelector('.assessment-header').className = `assessment-header grade-${grade}`;
        $('overallIcon').textContent = gIcon;
        $('overallTitle').textContent = gTitle;
        $('overallDesc').textContent = gDesc;

        const details = $('assessmentDetails');
        details.innerHTML = '';
        results.forEach(r => {
            const row = document.createElement('div');
            row.className = 'assess-row';
            row.innerHTML = `
                <span class="assess-icon">${r.icon}</span>
                <span class="assess-name">${r.name}</span>
                <span class="assess-value">${r.val} ${r.unit || ''}</span>
                <div class="assess-bar-wrap"><div class="assess-bar ${r.status}" style="width: ${r.pct}%"></div></div>
                <span class="assess-label ${r.status}">${r.label}</span>
            `;
            details.appendChild(row);
        });
    }

    // =====================
    //  WATER CHANGE
    // =====================
    function renderWaterChange() {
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

    function logWaterChange() {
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
                toast(`Wasserwechsel (${pct}%) eingetragen 💧`, 'success');
            }
        });
    }

    function logStock() {
        openModal({
            title: 'Besatz eintragen',
            body: 'Welche Fische wurden hinzugefügt oder entfernt?',
            customHTML: `
                <label for="stockSpeciesInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Fischart (z.B. Neon Tetra, Guppy)</label>
                <input type="text" id="stockSpeciesInput" placeholder="Fischname oder Art" maxlength="50" style="width:100%;margin-bottom:0.6rem;">
                <label for="stockCountInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Anzahl (negativ für Entfernung)</label>
                <input type="number" id="stockCountInput" value="1" style="width:100%;margin-bottom:0.6rem;">
                <label for="stockDateInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Datum</label>
                <input type="date" id="stockDateInput" value="${todayISO()}" style="width:100%;">
            `,
            confirmText: 'Eintragen',
            onConfirm: () => {
                const species = $('stockSpeciesInput').value.trim();
                const count = parseInt($('stockCountInput').value, 10);
                const date = $('stockDateInput').value || todayISO();
                if (!species) {
                    toast('Fischart angeben.', 'error');
                    return false;
                }
                if (isNaN(count) || count === 0) {
                    toast('Anzahl muss größer oder kleiner als 0 sein.', 'error');
                    return false;
                }
                const tank = activeTank();
                tank.entries.unshift({
                    id: 'e-' + Date.now(),
                    type: 'stock',
                    date,
                    species,
                    count,
                    notes: '',
                    timestamp: Date.now()
                });
                sortEntries(tank);
                saveState();
                renderOnboarding();
                renderLog();
                const emoji = count > 0 ? '🐟' : '❌';
                const action = count > 0 ? 'hinzugefügt' : 'entfernt';
                toast(`${Math.abs(count)} ${species} ${action} ${emoji}`, 'success');
            }
        });
    }

    // =====================
    //  MONTHLY STATS
    // =====================
    function renderMonthlyStats() {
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

    // =====================
    //  FORM SUBMIT / EDIT
    // =====================
    function handleSubmit(e) {
        e.preventDefault();

        // Validate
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
            const idx = tank.entries.findIndex(e => e.id === editId);
            if (idx !== -1) {
                tank.entries[idx] = { ...tank.entries[idx], ...data };
                sortEntries(tank);
                saveState();
                clearEditState();
                refreshAll();
                switchTab('overview');
                toast('Eintrag aktualisiert ✓', 'success');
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
        $('toggleOptional').textContent = '➕ Mehr Parameter (GH, NO₂, NO₃…)';
        refreshAll();
        switchTab('overview');
        toast('Messung gespeichert! 🐠', 'success');
    }

    function startEdit(id) {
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
        // Optionale Felder öffnen falls Werte vorhanden
        const hasOpt = ['gh', 'no2', 'no3', 'nh4', 'co2'].some(k => entry[k] !== null && entry[k] !== undefined);
        if (hasOpt) {
            $('optionalFields').classList.add('active');
            $('toggleOptional').textContent = '➖ Weniger Parameter';
        }
        $('formTitle').textContent = 'Eintrag bearbeiten';
        $('submitBtn').innerHTML = '💾 Änderungen speichern';
        $('cancelEdit').hidden = false;
        switchTab('entry');
    }

    function clearEditState() {
        $('editId').value = '';
        $('aqForm').reset();
        $('date').value = todayISO();
        $('formTitle').textContent = 'Neue Messung';
        $('submitBtn').innerHTML = '💾 Messung speichern';
        $('cancelEdit').hidden = true;
        $('optionalFields').classList.remove('active');
        $('toggleOptional').textContent = '➕ Mehr Parameter (GH, NO₂, NO₃…)';
        PARAM_KEYS.forEach(clearFieldError);
    }

    function prefillFromLast() {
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
            $('toggleOptional').textContent = '➖ Weniger Parameter';
        }
        toast('Werte übernommen ↩️', 'success', 1500);
    }

    // =====================
    //  VALIDATION
    // =====================
    function validateField(key) {
        const el = $(key);
        if (!el) return true;
        const raw = el.value;
        if (raw === '') {
            clearFieldError(key);
            return true;
        }
        const v = parseFloat(raw);
        const lim = HARD_LIMITS[key];
        const meta = PARAM_META[key];
        if (isNaN(v)) {
            showFieldError(key, 'Ungültige Zahl');
            return false;
        }
        if (lim && (v < lim.min || v > lim.max)) {
            showFieldError(key, `${meta.name} muss zwischen ${lim.min} und ${lim.max} ${meta.unit} liegen`);
            return false;
        }
        clearFieldError(key);
        return true;
    }

    function showFieldError(key, msg) {
        const el = $(key);
        const err = qs(`[data-error-for="${key}"]`);
        if (el) { el.classList.add('invalid'); el.setAttribute('aria-invalid', 'true'); }
        if (err) { err.textContent = msg; err.classList.add('show'); }
    }

    function clearFieldError(key) {
        const el = $(key);
        const err = qs(`[data-error-for="${key}"]`);
        if (el) { el.classList.remove('invalid'); el.removeAttribute('aria-invalid'); }
        if (err) { err.textContent = ''; err.classList.remove('show'); }
    }

    // =====================
    //  DELETE WITH UNDO
    // =====================
    function requestDelete(id) {
        if (deleteTimeout) { clearTimeout(deleteTimeout); executeDelete(); }
        const tank = activeTank();
        const entry = tank.entries.find(e => e.id === id);
        if (!entry) return;
        pendingDelete = { tankId: tank.id, id };
        const dStr = formatDate(entry.date);

        const t = toast(`Eintrag vom ${dStr} wird gelöscht…`, 'warning', 5000);
        const undoBtn = document.createElement('button');
        undoBtn.textContent = 'Undo';
        undoBtn.style.cssText = 'background:#fff;color:#0c1e3a;border:none;padding:3px 10px;border-radius:6px;margin-left:10px;cursor:pointer;font-weight:700;font-size:0.82rem;font-family:inherit;';
        undoBtn.addEventListener('click', () => {
            clearTimeout(deleteTimeout);
            deleteTimeout = null;
            pendingDelete = null;
            t.remove();
            toast('Löschen abgebrochen ✓', 'success');
        });
        if (t) t.appendChild(undoBtn);

        deleteTimeout = setTimeout(executeDelete, 5000);
    }

    function executeDelete() {
        if (!pendingDelete) return;
        const tank = state.tanks.find(t => t.id === pendingDelete.tankId);
        if (tank) {
            tank.entries = tank.entries.filter(e => e.id !== pendingDelete.id);
            saveState();
            refreshAll();
        }
        pendingDelete = null;
        deleteTimeout = null;
    }

    // =====================
    //  LOG RENDERING + FILTERS
    // =====================
    function renderLog() {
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
                <span class="empty-icon">🐟</span>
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
        if (isWc) badge = ` <span class="log-wc-badge">💧 Wasserwechsel</span>`;
        if (isStock) badge = ` <span class="log-wc-badge">🐟 Besatz</span>`;
        date.innerHTML = `📅 ${dateStr}` + badge;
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
            tag.textContent = `💧 ${entry.wcPercent || '–'}% gewechselt`;
            values.appendChild(tag);
        } else if (isStock) {
            const tag = document.createElement('span');
            const emoji = entry.count > 0 ? '➕' : '➖';
            tag.textContent = `${emoji} ${Math.abs(entry.count)}× ${entry.species}`;
            values.appendChild(tag);
        } else {
            PARAM_KEYS.forEach(key => {
                if (entry[key] === null || entry[key] === undefined) return;
                const meta = PARAM_META[key];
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

    // =====================
    //  CHART
    // =====================
    function renderChart() {
        if (typeof Chart === 'undefined') return;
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
            if (chart) { chart.destroy(); chart = null; }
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

        if (chart) chart.destroy();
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

    function hexToRgba(hex, alpha) {
        hex = (hex || '').replace('#', '').trim();
        if (hex.length !== 6) return `rgba(0, 180, 216, ${alpha})`;
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    // =====================
    //  EXPORT / IMPORT
    // =====================
    function handleExport() {
        const total = state.tanks.reduce((n, t) => n + t.entries.length, 0);
        if (!total) { toast('Keine Daten vorhanden!', 'error'); return; }
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement('a'), {
            href: url,
            download: `aqualog_backup_${todayISO()}.json`
        });
        a.click();
        URL.revokeObjectURL(url);
        toast('Backup erstellt! 💾', 'success');
    }

    function handleImport(e) {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
            try {
                const data = JSON.parse(ev.target.result);
                let importedState = null;

                if (data && data.version === 2 && Array.isArray(data.tanks)) {
                    importedState = data;
                } else if (Array.isArray(data)) {
                    // Legacy single-tank import
                    const id = 'tank-' + Date.now();
                    importedState = {
                        version: 2,
                        activeTankId: id,
                        tanks: [makeTank(id, 'Importiertes Becken', 'freshwater',
                            data.map(d => ({ ...d, type: 'measurement' })))],
                        ui: state.ui
                    };
                } else {
                    toast('Ungültiges Format!', 'error');
                    return;
                }

                openModal({
                    title: 'Daten importieren?',
                    body: `Bestehende Daten werden überschrieben. ${importedState.tanks.length} Becken werden importiert.`,
                    confirmText: 'Importieren',
                    confirmClass: 'btn-danger',
                    onConfirm: () => {
                        state = importedState;
                        saveState();
                        refreshAll();
                        toast('Import erfolgreich! 📂', 'success');
                    }
                });
            } catch {
                toast('Fehler beim Lesen der Datei!', 'error');
            }
        };
        reader.readAsText(file);
        $('importFile').value = '';
    }

    // =====================
    //  MODAL
    // =====================
    let modalConfirmHandler = null;
    let modalTriggerEl = null;

    function openModal({ title, body = '', customHTML = '', confirmText = 'OK', cancelText = 'Abbrechen', confirmClass = 'btn-primary', onConfirm = null }) {
        modalTriggerEl = document.activeElement;
        $('modalTitle').textContent = title;
        $('modalBody').textContent = body;
        $('modalBody').style.display = body ? '' : 'none';
        $('modalCustom').innerHTML = customHTML;
        const cBtn = $('modalConfirm');
        const xBtn = $('modalCancel');
        cBtn.textContent = confirmText;
        xBtn.textContent = cancelText;
        cBtn.className = confirmClass;
        modalConfirmHandler = onConfirm;
        $('modal').hidden = false;

        cBtn.onclick = () => {
            if (modalConfirmHandler) {
                const r = modalConfirmHandler();
                if (r === false) return;
            }
            closeModal(true);
        };
        xBtn.onclick = () => closeModal(false);

        // Auto-focus first input
        setTimeout(() => {
            const inp = $('modalCustom').querySelector('input, select, textarea');
            if (inp) inp.focus();
            else cBtn.focus();
        }, 50);
    }

    function closeModal() {
        $('modal').hidden = true;
        $('modalCustom').innerHTML = '';
        modalConfirmHandler = null;
        if (modalTriggerEl) { modalTriggerEl.focus(); modalTriggerEl = null; }
    }

    $('modal').addEventListener('keydown', e => {
        if (e.key !== 'Tab' || $('modal').hidden) return;
        const focusable = Array.from($('modal').querySelectorAll(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
        ));
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    // =====================
    //  TOAST
    // =====================
    function toast(message, type = 'info', duration = 3000) {
        const container = $('toast-container');
        if (!container) return null;
        const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
        const el = document.createElement('div');
        el.className = `toast ${type}`;

        const iconSpan = document.createElement('span');
        iconSpan.className = 'toast-icon';
        iconSpan.textContent = icons[type] || '';
        const msgSpan = document.createElement('span');
        msgSpan.textContent = message;
        el.appendChild(iconSpan);
        el.appendChild(msgSpan);
        container.appendChild(el);

        if (duration > 0) {
            setTimeout(() => {
                el.style.opacity = '0';
                el.style.transform = 'translateY(20px)';
                el.style.transition = 'all 0.3s ease';
                setTimeout(() => el.remove(), 300);
            }, duration);
        }
        return el;
    }

    // =====================
    //  HELPERS
    // =====================
    function sortEntries(tank) {
        tank.entries.sort((a, b) => new Date(b.date) - new Date(a.date));
    }

    function todayISO() {
        return new Date().toISOString().split('T')[0];
    }

    function formatDate(iso) {
        if (!iso) return '–';
        try {
            return new Date(iso).toLocaleDateString('de-DE');
        } catch { return iso; }
    }

    function daysSince(iso) {
        const ms = Date.now() - new Date(iso).setHours(0,0,0,0);
        return Math.max(0, Math.floor(ms / (24 * 3600 * 1000)));
    }

    function numOrNull(v) {
        if (v === '' || v === null || v === undefined) return null;
        const n = parseFloat(v);
        return isNaN(n) ? null : n;
    }

    function escapeAttr(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
    }

    function formatTag(key, val) {
        const meta = PARAM_META[key];
        if (key === 'temp') return `🌡️ ${val}°C`;
        if (key === 'ph')   return `🧪 pH ${val}`;
        return `${meta.icon} ${meta.name} ${val}`;
    }

    // =====================
    //  TUTORIAL
    // =====================
    const TUTORIAL_STEPS = [
        {
            icon: '🐠',
            title: 'Willkommen bei AquaLog!',
            text: 'AquaLog hilft dir, die Wasserwerte deines Aquariums im Blick zu behalten – komplett offline und ohne Account. Dieses Tutorial führt dich in ca. 2 Minuten durch alle wichtigen Funktionen.',
            tips: [
                { icon: '🔒', text: 'Alle deine Daten bleiben lokal auf deinem Gerät – sie verlassen niemals den Browser.' },
                { icon: '📱', text: 'AquaLog funktioniert auch als App: Tippe im Browser auf „Zum Home-Bildschirm hinzufügen".' }
            ],
            target: null,
            tab: null
        },
        {
            icon: '🧭',
            title: 'Die 4 Tabs',
            text: 'AquaLog ist in vier Bereiche aufgeteilt, die du oben über die Tab-Leiste erreichst. Jeder Tab hat eine klare Aufgabe – so findest du immer schnell, was du brauchst.',
            tips: [
                { icon: '📊', text: 'Übersicht: Aktuelle Werte, Bewertung, Wasserwechsel-Status' },
                { icon: '📝', text: 'Eintrag: Neue Messung erfassen oder bestehende bearbeiten' },
                { icon: '📈', text: 'Verlauf: Graphen über die Zeit + komplettes Protokoll' },
                { icon: '⚙️', text: 'Einstellungen: Becken, Idealwerte, Datenexport' }
            ],
            target: '.tab-nav',
            tab: 'overview'
        },
        {
            icon: '📊',
            title: 'Tab 1: Übersicht',
            text: 'Die Übersicht ist deine Startseite. Hier siehst du auf einen Blick den aktuellen Zustand deines Beckens – ohne scrollen, ohne suchen.',
            tips: [
                { icon: '🟢', text: 'Die farbigen Kacheln zeigen sofort ob ein Wert im grünen Bereich (grün), leicht abweichend (gelb) oder kritisch (rot) ist.' },
                { icon: '▲', text: 'Die kleinen Pfeile in den Kacheln zeigen ob der Wert seit dem letzten Eintrag gestiegen, gefallen oder stabil geblieben ist.' },
                { icon: '📋', text: 'Darunter siehst du das Bewertungs-Panel mit einer detaillierten Analyse aller eingetragenen Parameter.' }
            ],
            target: '#dashboard',
            tab: 'overview'
        },
        {
            icon: '💧',
            title: 'Wasserwechsel-Tracker',
            text: 'Der Wasserwechsel-Tracker erinnert dich automatisch, wann der nächste Wechsel fällig ist. Der Fortschrittsbalken zeigt an, wie viel Zeit seit dem letzten Wechsel vergangen ist.',
            tips: [
                { icon: '🟩', text: 'Grüner Balken: du bist im Plan. Gelb: bald fällig. Rot: überfällig.' },
                { icon: '💡', text: 'Klicke auf „Wasserwechsel eintragen", um einen Wechsel zu protokollieren (Datum + Prozentsatz).' },
                { icon: '⚙️', text: 'Das Intervall (Standard: 7 Tage) kannst du unter Einstellungen individuell anpassen.' }
            ],
            target: '#waterChangeCard',
            tab: 'overview'
        },
        {
            icon: '➕',
            title: 'Schnelleintrag – der + Button',
            text: 'Der leuchtende Cyan-Button unten rechts ist der schnellste Weg zu einem neuen Eintrag. Er ist auf allen Tabs erreichbar und führt dich direkt zum Formular.',
            tips: [
                { icon: '⚡', text: 'Auf mobilen Geräten liegt der Button genau im Daumenbereich – kein langes Scrollen nötig.' },
                { icon: '📅', text: 'Das aktuelle Datum wird automatisch vorausgefüllt.' }
            ],
            target: '#fab',
            tab: 'overview'
        },
        {
            icon: '📝',
            title: 'Tab 2: Messung eintragen',
            text: 'Hier trägst du deine Messwerte ein. Datum ist Pflicht – alle anderen Felder sind optional. Du kannst also auch nur einzelne Parameter messen und eintragen.',
            tips: [
                { icon: '🔢', text: 'Temperatur, pH und KH sind die drei Basis-Parameter, die immer angezeigt werden.' },
                { icon: '➕', text: 'Mit dem „Mehr Parameter"-Button öffnest du die optionalen Felder: GH, NO₂, NO₃, NH₄ und CO₂.' },
                { icon: '🚨', text: 'Gibst du einen unmöglichen Wert ein (z. B. pH 15), erscheint sofort eine rote Fehlermeldung unter dem Feld.' }
            ],
            target: '#aqForm',
            tab: 'entry'
        },
        {
            icon: '↩️',
            title: 'Werte schnell übernehmen',
            text: 'Haben sich deine Werte kaum verändert? Mit diesem Button füllst du das Formular mit den Werten des letzten Eintrags vor – du änderst nur, was sich wirklich verändert hat.',
            tips: [
                { icon: '⏱️', text: 'Spart Zeit bei regelmäßigen Messungen – besonders wenn nur Temperatur und pH schwanken.' },
                { icon: '🗓️', text: 'Das Datum wird immer auf „heute" gesetzt, auch wenn du die anderen Werte übernimmst.' }
            ],
            target: '#prefillLast',
            tab: 'entry'
        },
        {
            icon: '✏️',
            title: 'Einträge bearbeiten & löschen',
            text: 'Du hast dich vertippt? Im Verlauf-Tab hat jeder Eintrag einen „Bearbeiten"-Button. Das Formular öffnet sich mit den alten Werten vorausgefüllt – ändere nur was nötig ist.',
            tips: [
                { icon: '🗑️', text: 'Der „Löschen"-Button gibt dir 5 Sekunden Zeit zum Rückgängigmachen – eine „Undo"-Schaltfläche erscheint im Toast unten.' },
                { icon: '💡', text: 'Wasserwechsel-Einträge können nur gelöscht, nicht bearbeitet werden.' }
            ],
            target: '#logList',
            tab: 'history'
        },
        {
            icon: '📈',
            title: 'Tab 3: Verlaufsgraphen',
            text: 'Der Graph zeigt, wie sich ein Parameter über die Zeit entwickelt. Grüne Punkte liegen im Idealbereich, rote liegen außerhalb. Die gestrichelten Linien markieren den Idealbereich.',
            tips: [
                { icon: '🎛️', text: 'Oben wählst du den Parameter (Temp, pH, KH …) und den Zeitraum (7 Tage bis alle Einträge).' },
                { icon: '👆', text: 'Fahre mit dem Finger oder der Maus über den Graphen – ein Tooltip zeigt den genauen Wert für dieses Datum.' },
                { icon: '📉', text: 'Mindestens 2 Einträge mit dem gewählten Parameter sind nötig, damit der Graph erscheint.' }
            ],
            target: '.chart-wrap',
            tab: 'history'
        },
        {
            icon: '🔍',
            title: 'Protokoll & Suche',
            text: 'Unter dem Graphen findest du alle Einträge in chronologischer Reihenfolge. Werte, die außerhalb des Idealbereichs liegen, haben einen roten Rahmen.',
            tips: [
                { icon: '🔎', text: '„In Notizen suchen" durchsucht den Freitext aller Einträge in Echtzeit.' },
                { icon: '⚠️', text: 'Der Filter „Mit Warnungen" zeigt alle Einträge, bei denen mindestens ein Wert abweicht.' },
                { icon: '💧', text: '„Nur Wasserwechsel" filtert auf reine Wasserwechsel-Einträge.' }
            ],
            target: '.log-filters',
            tab: 'history'
        },
        {
            icon: '🐟',
            title: 'Tab 4: Mehrere Becken',
            text: 'Du betreibst mehr als ein Aquarium? Lege beliebig viele Becken an. Jedes Becken speichert seine eigenen Einträge, Idealwerte und das Wasserwechsel-Intervall.',
            tips: [
                { icon: '🔄', text: 'Im Header-Dropdown kannst du jederzeit zwischen Becken wechseln – alle Ansichten aktualisieren sich sofort.' },
                { icon: '🎯', text: 'Beim Anlegen wählst du ein Profil: Süßwasser, Meerwasser oder Brackwasser – das legt die Standard-Idealwerte fest.' },
                { icon: '✏️', text: 'Becken können umbenannt, das Profil gewechselt oder das Becken komplett gelöscht werden.' }
            ],
            target: '#tankList',
            tab: 'settings'
        },
        {
            icon: '🎯',
            title: 'Idealwerte anpassen',
            text: 'Jede Fischart hat andere Anforderungen. Hier kannst du die Grenzwerte für jeden Parameter individuell festlegen – das Bewertungs-Panel und die Graphen passen sich sofort an.',
            tips: [
                { icon: '🌊', text: 'Süßwasser: pH 6.5–7.5 · Meerwasser: pH 8.0–8.4 · Brackwasser: pH 7.5–8.2' },
                { icon: '✏️', text: 'Ändere einen Wert → das Becken wechselt automatisch auf „Benutzerdefiniert".' },
                { icon: '🔄', text: '„Auf Standard zurücksetzen" stellt das gewählte Profil wieder her.' }
            ],
            target: '#idealEditor',
            tab: 'settings'
        },
        {
            icon: '💾',
            title: 'Daten exportieren & importieren',
            text: 'Exportiere regelmäßig ein Backup deiner Daten als JSON-Datei. Damit kannst du sie auf einem anderen Gerät weiterverwenden oder als Sicherung aufbewahren.',
            tips: [
                { icon: '📁', text: 'Die Export-Datei enthält alle Becken und alle Einträge – ein einziges Backup für alles.' },
                { icon: '⚠️', text: 'Beim Import werden bestehende Daten überschrieben. Du wirst vorher gefragt.' },
                { icon: '🔄', text: 'Alte Backups (aus einer früheren Version) werden automatisch erkannt und umgewandelt.' }
            ],
            target: '.data-actions',
            tab: 'settings'
        },
        {
            icon: '🎉',
            title: 'Du bist bereit!',
            text: 'Das war alles! Du kennst jetzt alle Funktionen von AquaLog. Das Tutorial startest du jederzeit neu über den ❓-Button oben rechts im Header.',
            tips: [
                { icon: '🌿', text: 'Tipp: Trage mindestens einmal pro Woche deine Werte ein – so erkennst du Trends frühzeitig.' },
                { icon: '📊', text: 'Je mehr Einträge du hast, desto aussagekräftiger werden die Verlaufsgraphen.' }
            ],
            target: null,
            tab: null
        }
    ];

    let tutorialStep = 0;
    let tutorialActive = false;
    let tutorialResizeHandler = null;
    let tutorialScrollHandler = null;
    let tutorialResizeObserver = null;
    let tutorialCurrentTarget = null;
    let tutorialSavedEntries = null; // saved snapshot of entries before demo injection

    const DEMO_IDS = ['__demo_measurement_1__', '__demo_measurement_2__', '__demo_wc__'];

    function injectDemoData() {
        const tank = activeTank();
        tutorialSavedEntries = deepClone(tank.entries);

        const today = todayISO();
        const yesterday = new Date(Date.now() - 3 * 86400000).toISOString().split('T')[0];
        const lastWeek  = new Date(Date.now() - 8 * 86400000).toISOString().split('T')[0];

        tank.entries = [
            {
                id: '__demo_measurement_1__', type: 'measurement',
                date: today,
                temp: 25.5, ph: 7.2, kh: 6, gh: 10,
                no2: 0.05, no3: 15, nh4: 0.02, co2: 22,
                notes: 'Beispiel-Messung (Tutorial)',
                timestamp: Date.now()
            },
            {
                id: '__demo_measurement_2__', type: 'measurement',
                date: lastWeek,
                temp: 26.1, ph: 7.0, kh: 5, gh: 9,
                no2: 0.08, no3: 20, nh4: 0.03, co2: 20,
                notes: '',
                timestamp: Date.now() - 8 * 86400000
            },
            {
                id: '__demo_wc__', type: 'wc',
                date: yesterday,
                wcPercent: 30, notes: '',
                timestamp: Date.now() - 3 * 86400000
            }
        ];
        saveState();
        refreshAll();
    }

    function removeDemoData() {
        const tank = activeTank();
        if (tutorialSavedEntries !== null) {
            tank.entries = tutorialSavedEntries;
            tutorialSavedEntries = null;
            saveState();
            refreshAll();
        }
    }

    function startTutorial(step = 0) {
        tutorialStep = step;
        tutorialActive = true;
        document.body.classList.add('tutorial-active');
        $('tutorial').hidden = false;
        $('tutorial').removeAttribute('aria-hidden');
        $('fab').classList.add('hidden');

        injectDemoData();

        renderTutorialStep();
        bindTutorialEvents();

        // Reposition on viewport changes
        tutorialResizeHandler = () => repositionCurrent();
        tutorialScrollHandler = () => repositionCurrent();
        window.addEventListener('resize', tutorialResizeHandler);
        window.addEventListener('scroll', tutorialScrollHandler, { passive: true });
    }

    function bindTutorialEvents() {
        $('tutorialClose').onclick = stopTutorial;
        $('tutorialNext').onclick = () => {
            if (tutorialStep < TUTORIAL_STEPS.length - 1) {
                tutorialStep++;
                renderTutorialStep();
            } else {
                stopTutorial();
            }
        };
        $('tutorialBack').onclick = () => {
            if (tutorialStep > 0) {
                tutorialStep--;
                renderTutorialStep();
            }
        };
    }

    function stopTutorial() {
        tutorialActive = false;
        document.body.classList.remove('tutorial-active');
        $('tutorial').hidden = true;
        $('tutorial').setAttribute('aria-hidden', 'true');
        clearSpotlight();
        if (tutorialResizeHandler) window.removeEventListener('resize', tutorialResizeHandler);
        if (tutorialScrollHandler) window.removeEventListener('scroll', tutorialScrollHandler);
        if (tutorialResizeObserver) { tutorialResizeObserver.disconnect(); tutorialResizeObserver = null; }
        tutorialResizeHandler = null;
        tutorialScrollHandler = null;
        tutorialCurrentTarget = null;

        // Restore original entries (removes demo data)
        removeDemoData();

        // Switch back to overview so user sees the welcome screen (if no real entries)
        switchTab('overview');

        // Re-show FAB if applicable
        const activeTab = qs('.tab-btn.active')?.dataset.tab;
        if (activeTab === 'overview' || activeTab === 'history') {
            $('fab').classList.remove('hidden');
        }
    }

    function repositionCurrent() {
        if (!tutorialActive) return;
        const step = TUTORIAL_STEPS[tutorialStep];
        const effectiveTarget = step.target
            ? (resolveTarget(step.target) ? step.target : resolveTarget('#onboarding') ? '#onboarding' : null)
            : null;
        if (effectiveTarget) {
            updateSpotlightRect(effectiveTarget);
            positionCard(effectiveTarget);
        } else {
            clearSpotlight();
            positionCard(null);
        }
    }

    function renderTutorialStep() {
        const step = TUTORIAL_STEPS[tutorialStep];
        const total = TUTORIAL_STEPS.length;

        // Switch tab if needed (without auto-scroll)
        const currentTab = qs('.tab-btn.active')?.dataset.tab;
        const tabChanged = step.tab && currentTab !== step.tab;
        if (step.tab) switchTab(step.tab, { noScroll: true });

        // Counter label
        const counterEl = $('tutorialCard').querySelector('.tutorial-counter');
        if (counterEl) counterEl.textContent = `Schritt ${tutorialStep + 1} von ${total}`;

        // Content
        $('tutorialIcon').textContent = step.icon;
        $('tutorialTitle').textContent = step.title;
        $('tutorialText').textContent = step.text;

        // Tips
        const body = $('tutorialCard').querySelector('.tutorial-body');
        const oldTips = body.querySelector('.tutorial-tips');
        if (oldTips) oldTips.remove();
        if (step.tips && step.tips.length) {
            const tipsWrap = document.createElement('div');
            tipsWrap.className = 'tutorial-tips';
            step.tips.forEach(t => {
                const tip = document.createElement('div');
                tip.className = 'tutorial-tip';
                const icon = document.createElement('span');
                icon.className = 'tutorial-tip-icon';
                icon.textContent = t.icon;
                const txt = document.createElement('span');
                txt.textContent = t.text;
                tip.appendChild(icon);
                tip.appendChild(txt);
                tipsWrap.appendChild(tip);
            });
            body.appendChild(tipsWrap);
        }

        // Dots
        $('tutorialDots').innerHTML = '';
        TUTORIAL_STEPS.forEach((_, i) => {
            const dot = document.createElement('span');
            dot.className = 'tutorial-dot' +
                (i === tutorialStep ? ' active' : i < tutorialStep ? ' done' : '');
            $('tutorialDots').appendChild(dot);
        });

        // Buttons
        $('tutorialBack').style.display = tutorialStep === 0 ? 'none' : '';
        $('tutorialNext').textContent = tutorialStep === total - 1 ? '✓ Los geht\'s!' : 'Weiter →';

        // Disconnect previous resize observer
        if (tutorialResizeObserver) { tutorialResizeObserver.disconnect(); tutorialResizeObserver = null; }
        tutorialCurrentTarget = step.target ? qs(step.target) : null;

        // Resolve target – fall back to onboarding card if primary target is hidden
        const effectiveTarget = step.target
            ? (resolveTarget(step.target) ? step.target : resolveTarget('#onboarding') ? '#onboarding' : null)
            : null;

        tutorialCurrentTarget = effectiveTarget ? qs(effectiveTarget) : null;

        if (effectiveTarget) {
            const target = qs(effectiveTarget);
            scrollTargetIntoView(target);
            const delay = tabChanged ? 420 : 80;
            setTimeout(() => {
                updateSpotlightRect(effectiveTarget);
                positionCard(effectiveTarget);
            }, delay);
            if ('ResizeObserver' in window) {
                tutorialResizeObserver = new ResizeObserver(() => repositionCurrent());
                tutorialResizeObserver.observe(target);
            }
        } else {
            clearSpotlight();
            const delay = tabChanged ? 320 : 10;
            setTimeout(() => positionCard(null), delay);
        }
    }

    function isElementVisible(el) {
        if (!el) return false;
        if (el.hidden) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 || rect.height > 0;
    }

    function resolveTarget(selector) {
        if (!selector) return null;
        const el = qs(selector);
        return isElementVisible(el) ? el : null;
    }

    function scrollTargetIntoView(target) {
        if (!isElementVisible(target)) return;
        const rect = target.getBoundingClientRect();
        const vh = window.innerHeight;
        // Sticky offset: header (~73px) + tab nav (~58px)
        const stickyTop = 140;
        const desiredTop = stickyTop + 24;
        const desiredCenter = vh / 2;
        const targetCenter = (rect.top + rect.bottom) / 2;

        let scrollDelta = 0;
        if (rect.height + stickyTop + 24 < vh - 100) {
            scrollDelta = targetCenter - Math.max(desiredCenter, stickyTop + rect.height / 2 + 24);
        } else {
            scrollDelta = rect.top - desiredTop;
        }
        if (Math.abs(scrollDelta) > 4) {
            window.scrollBy({ top: scrollDelta, behavior: 'auto' });
        }
    }

    function updateSpotlightRect(selector) {
        const target = qs(selector);
        const spotlight = $('tutorialSpotlight');
        if (!target) { clearSpotlight(); return; }
        const rect = target.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) { clearSpotlight(); return; }
        const pad = 8;
        spotlight.classList.remove('no-spotlight');
        spotlight.style.top    = (rect.top - pad) + 'px';
        spotlight.style.left   = (rect.left - pad) + 'px';
        spotlight.style.width  = (rect.width + pad * 2) + 'px';
        spotlight.style.height = (rect.height + pad * 2) + 'px';
    }

    function clearSpotlight() {
        $('tutorialSpotlight').classList.add('no-spotlight');
    }

    function positionCard(selector) {
        const card = $('tutorialCard');
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const cardW = card.offsetWidth || 400;
        const cardH = card.offsetHeight || 300;
        const margin = 16;

        const center = () => {
            card.style.top  = Math.max(margin, (vh - cardH) / 2) + 'px';
            card.style.left = Math.max(margin, (vw - cardW) / 2) + 'px';
        };

        if (!selector) { center(); return; }

        const target = qs(selector);
        if (!target) { center(); return; }

        const rect = target.getBoundingClientRect();
        const spotPad = 8;
        const spotBottom = rect.bottom + spotPad;
        const spotTop    = rect.top    - spotPad;
        const spotLeft   = rect.left   - spotPad;
        const spotRight  = rect.right  + spotPad;

        // Space available in each direction
        const spaceBelow = vh - spotBottom - margin;
        const spaceAbove = spotTop - margin;
        const spaceRight = vw - spotRight - margin;
        const spaceLeft  = spotLeft - margin;

        let top, left;

        if (spaceBelow >= cardH) {
            // Below spotlight
            top = spotBottom + margin;
            left = Math.max(margin, Math.min(rect.left, vw - cardW - margin));
        } else if (spaceAbove >= cardH) {
            // Above spotlight
            top = spotTop - cardH - margin;
            left = Math.max(margin, Math.min(rect.left, vw - cardW - margin));
        } else if (spaceRight >= cardW) {
            // Right of spotlight
            left = spotRight + margin;
            top = Math.max(margin, Math.min(rect.top, vh - cardH - margin));
        } else if (spaceLeft >= cardW) {
            // Left of spotlight
            left = spotLeft - cardW - margin;
            top = Math.max(margin, Math.min(rect.top, vh - cardH - margin));
        } else {
            // Fallback: centered
            center(); return;
        }

        card.style.top  = Math.max(margin, Math.min(top,  vh - cardH - margin)) + 'px';
        card.style.left = Math.max(margin, Math.min(left, vw - cardW - margin)) + 'px';
    }
});
