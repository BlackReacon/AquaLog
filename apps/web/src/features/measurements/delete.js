import { getState, activeTank, saveState } from '../../core/state.js';
import { formatDate } from '../../core/utils.js';
import { toast } from '../../ui/toast.js';
import { refreshAll } from '../../core/refresh.js';

let pendingDelete = null;
let deleteTimeout = null;

export function requestDelete(id) {
    if (deleteTimeout) {
        clearTimeout(deleteTimeout);
        executeDelete();
    }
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
        toast('Löschen abgebrochen', 'success');
    });
    if (t) t.appendChild(undoBtn);

    deleteTimeout = setTimeout(executeDelete, 5000);
}

export function executeDelete() {
    if (!pendingDelete) return;
    const state = getState();
    const tank = state.tanks.find(t => t.id === pendingDelete.tankId);
    if (tank) {
        tank.entries = tank.entries.filter(e => e.id !== pendingDelete.id);
        saveState();
        refreshAll();
    }
    pendingDelete = null;
    deleteTimeout = null;
}
