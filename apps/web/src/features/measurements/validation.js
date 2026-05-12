import { $, qs } from '../../core/dom.js';
import { HARD_LIMITS, PARAM_META } from '../../core/constants.js';

export function validateField(key) {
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

export function showFieldError(key, msg) {
    const el = $(key);
    const err = qs(`[data-error-for="${key}"]`);
    if (el) { el.classList.add('invalid'); el.setAttribute('aria-invalid', 'true'); }
    if (err) { err.textContent = msg; err.classList.add('show'); }
}

export function clearFieldError(key) {
    const el = $(key);
    const err = qs(`[data-error-for="${key}"]`);
    if (el) { el.classList.remove('invalid'); el.removeAttribute('aria-invalid'); }
    if (err) { err.textContent = ''; err.classList.remove('show'); }
}
