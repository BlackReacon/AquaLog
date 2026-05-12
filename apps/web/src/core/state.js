import { STORAGE_KEY, LEGACY_KEY, PROFILES } from './constants.js';
import { deepClone } from './utils.js';
import { toast } from '../ui/toast.js';

let state = loadState();

export function getState() {
    return state;
}

export function setState(newState) {
    state = newState;
}

export function loadState() {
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

export function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
        if (e.name === 'QuotaExceededError') {
            toast('Speicher voll! Bitte Daten exportieren und alte Einträge löschen.', 'error', 8000);
        }
    }
}

export function makeTank(id, name, profile, entries = []) {
    return {
        id,
        name,
        profile,
        ideal: profile === 'custom' ? deepClone(PROFILES.freshwater.ranges) : null,
        wcInterval: 7,
        entries
    };
}

export function activeTank() {
    if (!state.tanks || !state.tanks.length) {
        const id = 'tank-' + Date.now();
        const tank = makeTank(id, 'Mein Aquarium', 'freshwater');
        state.tanks = [tank];
        state.activeTankId = id;
        return tank;
    }
    const t = state.tanks.find(x => x.id === state.activeTankId) || state.tanks[0];
    state.activeTankId = t.id;
    return t;
}

export function tankIdeal(tank) {
    if (tank.profile === 'custom' && tank.ideal) return tank.ideal;
    return PROFILES[tank.profile]?.ranges || PROFILES.freshwater.ranges;
}

export function profileLabel(key) {
    return PROFILES[key]?.label || key;
}
