import { $ } from '../../core/dom.js';
import { todayISO } from '../../core/utils.js';
import { getState, setState, saveState, makeTank } from '../../core/state.js';
import { toast } from '../../ui/toast.js';
import { openModal } from '../../ui/modal.js';
import { refreshAll } from '../../core/refresh.js';

export function handleExport() {
    const state = getState();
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
    toast('Backup erstellt!', 'success');
}

export function handleImport(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
        try {
            const data = JSON.parse(ev.target.result);
            const currentState = getState();
            let importedState = null;

            if (data && data.version === 2 && Array.isArray(data.tanks)) {
                importedState = data;
            } else if (Array.isArray(data)) {
                const id = 'tank-' + Date.now();
                importedState = {
                    version: 2,
                    activeTankId: id,
                    tanks: [makeTank(id, 'Importiertes Becken', 'freshwater',
                        data.map(d => ({ ...d, type: 'measurement' })))],
                    ui: currentState.ui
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
                    setState(importedState);
                    saveState();
                    refreshAll();
                    toast('Import erfolgreich!', 'success');
                }
            });
        } catch {
            toast('Fehler beim Lesen der Datei!', 'error');
        }
    };
    reader.readAsText(file);
    $('importFile').value = '';
}
