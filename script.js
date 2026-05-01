document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const aqForm = document.getElementById('aqForm');
    const logList = document.getElementById('logList');
    const dateInput = document.getElementById('date');
    const exportBtn = document.getElementById('exportBtn');
    const importBtn = document.getElementById('importBtn');
    const importFile = document.getElementById('importFile');
    const themeToggle = document.getElementById('themeToggle');

    // Dashboard Elements
    const dashTemp = document.getElementById('dashTemp');
    const dashPH = document.getElementById('dashPH');
    const dashKH = document.getElementById('dashKH');
    const lastUpdate = document.getElementById('lastUpdate');

    // --- Theme Logic ---
    const currentTheme = localStorage.getItem('theme') || 'dark';
    if (currentTheme === 'light') {
        document.body.classList.add('light-mode');
    }

    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            document.body.classList.toggle('light-mode');
            const theme = document.body.classList.contains('light-mode') ? 'light' : 'dark';
            localStorage.setItem('theme', theme);
        });
    }

    // Set default date to today (if form exists)
    const today = new Date().toISOString().split('T')[0];
    if (dateInput) {
        dateInput.value = today;
    }

    // Load initial data
    let entries = loadFromStorage();
    updateUI();

    // --- Core Functions ---

    function loadFromStorage() {
        const stored = localStorage.getItem('aqualog_entries');
        return stored ? JSON.parse(stored) : [];
    }

    function saveToStorage(data) {
        localStorage.setItem('aqualog_entries', JSON.stringify(data));
    }

    function updateUI() {
        if (dashTemp) renderDashboard();
        if (logList) renderLog();
    }

    function renderDashboard() {
        if (entries.length === 0) {
            dashTemp.textContent = '--';
            dashPH.textContent = '--';
            dashKH.textContent = '--';
            lastUpdate.textContent = 'Noch keine Daten vorhanden';
            return;
        }

        const latest = entries[0];
        dashTemp.textContent = latest.temp || '--';
        dashPH.textContent = latest.ph || '--';
        dashKH.textContent = latest.kh || '--';
        
        const dateObj = new Date(latest.date);
        lastUpdate.textContent = `Zuletzt aktualisiert am ${dateObj.toLocaleDateString('de-DE')}`;
    }

    function renderLog() {
        if (entries.length === 0) {
            logList.innerHTML = '<p class="empty-msg">Noch keine Einträge vorhanden.</p>';
            return;
        }

        logList.innerHTML = '';
        entries.forEach((entry, index) => {
            const dateStr = new Date(entry.date).toLocaleDateString('de-DE');
            const item = document.createElement('div');
            item.className = 'log-item';
            
            let notesHtml = entry.notes ? `<div class="log-notes">${entry.notes}</div>` : '';
            
            item.innerHTML = `
                <div class="log-header">
                    <span>📅 ${dateStr}</span>
                    <button class="small-delete" onclick="deleteEntry(${index})" style="background:none; border:none; cursor:pointer; font-size: 0.8rem; color: #ff5252;">Löschen</button>
                </div>
                <div class="log-values">
                    <span>🌡️ ${entry.temp || '--'}°C</span>
                    <span>🧪 pH ${entry.ph || '--'}</span>
                    <span>💎 KH ${entry.kh || '--'}</span>
                </div>
                ${notesHtml}
            `;
            logList.appendChild(item);
        });
    }

    // --- Event Listeners ---

    if (aqForm) {
        aqForm.addEventListener('submit', (e) => {
            e.preventDefault();

            const newEntry = {
                date: document.getElementById('date').value,
                temp: document.getElementById('temp').value,
                ph: document.getElementById('ph').value,
                kh: document.getElementById('kh').value,
                notes: document.getElementById('notes').value,
                timestamp: Date.now()
            };

            entries.unshift(newEntry);
            entries.sort((a, b) => new Date(b.date) - new Date(a.date));

            saveToStorage(entries);
            updateUI();
            
            aqForm.reset();
            dateInput.value = today;
        });
    }

    window.deleteEntry = (index) => {
        if (confirm('Diesen Eintrag wirklich löschen?')) {
            entries.splice(index, 1);
            saveToStorage(entries);
            updateUI();
        }
    };

    // --- Import / Export ---

    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            if (entries.length === 0) {
                alert('Keine Daten zum Exportieren vorhanden.');
                return;
            }

            const dataStr = JSON.stringify(entries, null, 2);
            const blob = new Blob([dataStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            
            const a = document.createElement('a');
            const fileName = `aqualog_backup_${new Date().toISOString().split('T')[0]}.json`;
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
    }

    if (importBtn) {
        importBtn.addEventListener('click', () => {
            importFile.click();
        });
    }

    if (importFile) {
        importFile.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const importedData = JSON.parse(event.target.result);
                    if (Array.isArray(importedData)) {
                        if (confirm(`Sollen ${importedData.length} Einträge importiert werden? Bestehende Daten werden überschrieben.`)) {
                            entries = importedData;
                            saveToStorage(entries);
                            updateUI();
                            alert('Import erfolgreich!');
                        }
                    } else {
                        alert('Ungültiges Dateiformat.');
                    }
                } catch (err) {
                    alert('Fehler beim Lesen der Datei.');
                    console.error(err);
                }
            };
            reader.readAsText(file);
            importFile.value = '';
        });
    }
});