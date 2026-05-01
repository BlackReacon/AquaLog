document.addEventListener('DOMContentLoaded', () => {
    // --- Configuration ---
    const STORAGE_KEY = 'aqualog_entries';
    const IDEAL = {
        temp: { min: 24,   max: 26,   name: 'Temp',  unit: '°C',   icon: '🌡️' },
        ph:   { min: 6.5,  max: 7.5,  name: 'pH',    unit: '',     icon: '🧪' },
        kh:   { min: 4,    max: 8,    name: 'KH',    unit: '°dH',  icon: '💎' },
        gh:   { min: 6,    max: 16,   name: 'GH',    unit: '°dH',  icon: '💎' },
        no2:  { min: 0,    max: 0.1,  name: 'NO₂',   unit: 'mg/l', icon: '🦠' },
        no3:  { min: 0,    max: 25,   name: 'NO₃',   unit: 'mg/l', icon: '🌿' },
        nh4:  { min: 0,    max: 0.05, name: 'NH₄',   unit: 'mg/l', icon: '⚠️' },
        co2:  { min: 15,   max: 35,   name: 'CO₂',   unit: 'mg/l', icon: '💨' }
    };

    // --- State ---
    let entries = loadFromStorage();
    let deleteTimeout = null;
    let pendingDeleteIndex = null;

    // --- DOM Cache ---
    const $ = id => document.getElementById(id);
    const aqForm        = $('aqForm');
    const logList       = $('logList');
    const logCount      = $('logCount');
    const dateInput     = $('date');
    const exportBtn     = $('exportBtn');
    const importBtn     = $('importBtn');
    const importFile    = $('importFile');
    const themeToggle   = $('themeToggle');
    const toastContainer = $('toast-container');
    const optionalTrigger = $('toggleOptional');
    const optionalFields  = $('optionalFields');

    const dash = {
        temp: { val: $('dashTemp'), trend: $('trendTemp'), card: $('statTemp') },
        ph:   { val: $('dashPH'),   trend: $('trendPH'),   card: $('statPH') },
        kh:   { val: $('dashKH'),   trend: $('trendKH'),   card: $('statKH') },
        lastUpdate: $('lastUpdate')
    };

    // --- Init ---
    initTheme();
    if (dateInput) dateInput.value = todayISO();
    updateUI();
    bindEvents();

    // =====================
    //  THEME
    // =====================
    function initTheme() {
        if ((localStorage.getItem('theme') || 'dark') === 'light') {
            document.body.classList.add('light-mode');
        }
    }

    // =====================
    //  EVENT BINDING
    // =====================
    function bindEvents() {
        themeToggle?.addEventListener('click', () => {
            document.body.classList.toggle('light-mode');
            localStorage.setItem('theme', document.body.classList.contains('light-mode') ? 'light' : 'dark');
        });

        optionalTrigger?.addEventListener('click', () => {
            const isOpen = optionalFields.classList.toggle('active');
            optionalTrigger.textContent = isOpen
                ? '➖ Weniger Parameter'
                : '➕ Mehr Parameter (GH, NO₂, NO₃…)';
        });

        aqForm?.addEventListener('submit', handleSubmit);
        exportBtn?.addEventListener('click', handleExport);
        importBtn?.addEventListener('click', () => importFile?.click());
        importFile?.addEventListener('change', handleImport);

        // Event Delegation for delete buttons
        logList?.addEventListener('click', e => {
            const btn = e.target.closest('.btn-delete');
            if (btn) requestDelete(parseInt(btn.dataset.index, 10));
        });
    }

    // =====================
    //  FORM SUBMIT
    // =====================
    function handleSubmit(e) {
        e.preventDefault();

        const entry = {
            id:    Date.now(),
            date:  $('date').value,
            temp:  numOrNull($('temp').value),
            ph:    numOrNull($('ph').value),
            kh:    numOrNull($('kh').value),
            gh:    numOrNull($('gh')?.value),
            no2:   numOrNull($('no2')?.value),
            no3:   numOrNull($('no3')?.value),
            nh4:   numOrNull($('nh4')?.value),
            co2:   numOrNull($('co2')?.value),
            notes: $('notes').value.trim(),
            timestamp: Date.now()
        };

        entries.unshift(entry);
        entries.sort((a, b) => new Date(b.date) - new Date(a.date));
        saveToStorage(entries);
        updateUI();

        aqForm.reset();
        dateInput.value = todayISO();
        toast('Messung gespeichert! 🐠', 'success');
    }

    // =====================
    //  DELETE WITH UNDO
    // =====================
    function requestDelete(index) {
        if (deleteTimeout) { clearTimeout(deleteTimeout); executeDelete(); }

        pendingDeleteIndex = index;
        const d = new Date(entries[index].date).toLocaleDateString('de-DE');

        const t = toast(`Eintrag vom ${d} wird gelöscht…`, 'warning', 5000);
        const undoBtn = document.createElement('button');
        undoBtn.textContent = 'Undo';
        undoBtn.style.cssText = 'background:#fff;color:#0c1e3a;border:none;padding:3px 10px;border-radius:6px;margin-left:10px;cursor:pointer;font-weight:700;font-size:0.82rem;font-family:inherit;';
        undoBtn.addEventListener('click', () => {
            clearTimeout(deleteTimeout);
            deleteTimeout = null;
            pendingDeleteIndex = null;
            t.remove();
            toast('Löschen abgebrochen ✓', 'success');
        });
        t.appendChild(undoBtn);

        deleteTimeout = setTimeout(() => executeDelete(), 5000);
    }

    function executeDelete() {
        if (pendingDeleteIndex !== null) {
            entries.splice(pendingDeleteIndex, 1);
            saveToStorage(entries);
            updateUI();
            pendingDeleteIndex = null;
            deleteTimeout = null;
        }
    }

    // =====================
    //  UI RENDERING
    // =====================
    function updateUI() {
        renderDashboard();
        renderAssessment();
        renderLog();
        if (logCount) logCount.textContent = entries.length;
    }

    function renderDashboard() {
        if (!dash.temp.val) return;

        if (entries.length === 0) {
            ['temp', 'ph', 'kh'].forEach(k => {
                dash[k].val.textContent = '--';
                dash[k].trend.innerHTML = '';
                dash[k].card.className = 'stat-item';
            });
            dash.lastUpdate.textContent = 'Noch keine Daten vorhanden';
            return;
        }

        const cur = entries[0];
        const prev = entries[1] || null;

        renderStat('temp', cur.temp, prev?.temp);
        renderStat('ph', cur.ph, prev?.ph);
        renderStat('kh', cur.kh, prev?.kh);

        dash.lastUpdate.textContent = `Zuletzt: ${new Date(cur.date).toLocaleDateString('de-DE')}`;
    }

    function renderStat(key, val, prevVal) {
        const el = dash[key];
        el.val.textContent = val !== null ? val : '--';

        // Status color
        let cls = 'stat-item';
        if (val !== null && IDEAL[key]) {
            const { min, max } = IDEAL[key];
            if (val >= min && val <= max) cls += ' status-ok';
            else if (val < min * 0.85 || val > max * 1.15) cls += ' status-err';
            else cls += ' status-warn';
        }
        el.card.className = cls;

        // Trend arrow
        if (val !== null && prevVal !== null) {
            if (val > prevVal) el.trend.innerHTML = '<span class="trend-up">▲</span>';
            else if (val < prevVal) el.trend.innerHTML = '<span class="trend-down">▼</span>';
            else el.trend.innerHTML = '<span class="trend-stable">●</span>';
        } else {
            el.trend.innerHTML = '';
        }
    }

    // =====================
    //  ASSESSMENT
    // =====================
    function renderAssessment() {
        const panel = $('assessment');
        const header = panel?.querySelector('.assessment-header');
        const details = $('assessmentDetails');
        const overallIcon = $('overallIcon');
        const overallTitle = $('overallTitle');
        const overallDesc = $('overallDesc');
        if (!panel || entries.length === 0) {
            if (panel) panel.style.display = 'none';
            return;
        }

        panel.style.display = 'block';
        const latest = entries[0];
        const results = [];

        for (const [key, range] of Object.entries(IDEAL)) {
            const val = latest[key];
            if (val === null || val === undefined) continue;

            let status, label, pct;
            const { min, max } = range;

            if (val >= min && val <= max) {
                status = 'ok';
                label = 'Optimal';
                pct = 100;
            } else {
                // How far off from ideal range?
                let dist;
                if (val < min) {
                    dist = min > 0 ? (min - val) / min : 0;
                } else {
                    dist = max > 0 ? (val - max) / max : 1;
                }
                if (dist <= 0.15) {
                    status = 'warn';
                    label = val < min ? 'Etwas niedrig' : 'Etwas hoch';
                    pct = 70;
                } else {
                    status = 'err';
                    label = val < min ? 'Zu niedrig!' : 'Zu hoch!';
                    pct = 35;
                }
            }

            results.push({ key, val, status, label, pct, ...range });
        }

        // Overall grade
        const hasErr = results.some(r => r.status === 'err');
        const hasWarn = results.some(r => r.status === 'warn');
        let grade, gradeIcon, gradeTitle, gradeDesc;

        if (hasErr) {
            grade = 'err';
            gradeIcon = '🔴';
            gradeTitle = 'Achtung – Handlungsbedarf';
            gradeDesc = 'Ein oder mehrere Werte liegen deutlich außerhalb des Idealbereichs.';
        } else if (hasWarn) {
            grade = 'warn';
            gradeIcon = '🟡';
            gradeTitle = 'Leicht auffällig';
            gradeDesc = 'Einige Werte weichen leicht ab. Beobachte die Entwicklung.';
        } else {
            grade = 'ok';
            gradeIcon = '🟢';
            gradeTitle = 'Alles im grünen Bereich!';
            gradeDesc = 'Deine Wasserwerte sind optimal für deine Aquarienbewohner.';
        }

        header.className = `assessment-header grade-${grade}`;
        overallIcon.textContent = gradeIcon;
        overallTitle.textContent = gradeTitle;
        overallDesc.textContent = gradeDesc;

        // Detail rows
        details.innerHTML = '';
        results.forEach(r => {
            const row = document.createElement('div');
            row.className = 'assess-row';
            row.innerHTML = `
                <span class="assess-icon">${r.icon}</span>
                <span class="assess-name">${r.name}</span>
                <span class="assess-value">${r.val} ${r.unit}</span>
                <div class="assess-bar-wrap"><div class="assess-bar ${r.status}" style="width: ${r.pct}%"></div></div>
                <span class="assess-label ${r.status}">${r.label}</span>
            `;
            details.appendChild(row);
        });
    }

    function renderLog() {
        if (!logList) return;

        if (entries.length === 0) {
            logList.innerHTML = '<div class="empty-state"><span class="empty-icon">🐟</span><p>Noch keine Einträge vorhanden.<br>Starte deine erste Messung!</p></div>';
            return;
        }

        logList.innerHTML = '';
        entries.forEach((entry, i) => {
            const dateStr = new Date(entry.date).toLocaleDateString('de-DE');
            const item = document.createElement('div');
            item.className = 'log-item';

            // Build value tags
            const tags = [];
            if (entry.temp !== null) tags.push(`🌡️ ${entry.temp}°C`);
            if (entry.ph !== null)   tags.push(`🧪 pH ${entry.ph}`);
            if (entry.kh !== null)   tags.push(`💎 KH ${entry.kh}`);
            if (entry.gh !== null)   tags.push(`💎 GH ${entry.gh}`);
            if (entry.no2 !== null)  tags.push(`🦠 NO₂ ${entry.no2}`);
            if (entry.no3 !== null)  tags.push(`🌿 NO₃ ${entry.no3}`);
            if (entry.nh4 !== null)  tags.push(`⚠️ NH₄ ${entry.nh4}`);
            if (entry.co2 !== null)  tags.push(`💨 CO₂ ${entry.co2}`);

            const tagsHtml = tags.map(t => `<span>${t}</span>`).join('');

            item.innerHTML = `
                <div class="log-header">
                    <span class="log-date">📅 ${dateStr}</span>
                    <button class="btn-delete" data-index="${i}">Löschen</button>
                </div>
                <div class="log-values">${tagsHtml}</div>
                ${entry.notes ? '<div class="log-notes"></div>' : ''}
            `;

            // XSS-safe notes
            if (entry.notes) {
                item.querySelector('.log-notes').textContent = entry.notes;
            }

            logList.appendChild(item);
        });
    }

    // =====================
    //  IMPORT / EXPORT
    // =====================
    function handleExport() {
        if (!entries.length) { toast('Keine Daten vorhanden!', 'error'); return; }

        const blob = new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' });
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
        reader.onload = event => {
            try {
                const data = JSON.parse(event.target.result);
                if (!Array.isArray(data)) { toast('Ungültiges Format!', 'error'); return; }

                if (confirm(`${data.length} Einträge importieren?\nBestehende Daten werden überschrieben.`)) {
                    entries = data;
                    saveToStorage(entries);
                    updateUI();
                    toast('Import erfolgreich! 📂', 'success');
                }
            } catch {
                toast('Fehler beim Lesen der Datei!', 'error');
            }
        };
        reader.readAsText(file);
        importFile.value = '';
    }

    // =====================
    //  TOAST SYSTEM
    // =====================
    function toast(message, type = 'info', duration = 3000) {
        if (!toastContainer) return null;

        const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        el.innerHTML = `<span class="toast-icon">${icons[type] || ''}</span> <span>${message}</span>`;
        toastContainer.appendChild(el);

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
    function loadFromStorage() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
        } catch { return []; }
    }

    function saveToStorage(data) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }

    function todayISO() {
        return new Date().toISOString().split('T')[0];
    }

    function numOrNull(v) {
        const n = parseFloat(v);
        return isNaN(n) ? null : n;
    }
});