import { PARAM_META } from './constants.js';

export function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
}

export function todayISO() {
    return new Date().toISOString().split('T')[0];
}

export function formatDate(iso) {
    if (!iso) return '–';
    try {
        return new Date(iso).toLocaleDateString('de-DE');
    } catch { return iso; }
}

export function daysSince(iso) {
    const ms = Date.now() - new Date(iso).setHours(0, 0, 0, 0);
    return Math.max(0, Math.floor(ms / (24 * 3600 * 1000)));
}

export function numOrNull(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = parseFloat(v);
    return isNaN(n) ? null : n;
}

export function escapeAttr(s) {
    return String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

export function sortEntries(tank) {
    tank.entries.sort((a, b) => new Date(b.date) - new Date(a.date));
}

export function formatTag(key, val) {
    const meta = PARAM_META[key];
    if (key === 'temp') return `${val}°C`;
    if (key === 'ph')   return `pH ${val}`;
    return `${meta.name} ${val}`;
}

export function hexToRgba(hex, alpha) {
    hex = (hex || '').replace('#', '').trim();
    if (hex.length !== 6) return `rgba(0, 180, 216, ${alpha})`;
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
