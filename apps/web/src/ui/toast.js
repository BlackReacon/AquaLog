import { $ } from '../core/dom.js';
import { iconHtml } from './icons.js';

export function toast(message, type = 'info', duration = 3000) {
    const container = $('toast-container');
    if (!container) return null;
    const icons = { success: 'check', error: 'error', warning: 'warning', info: 'info' };
    const el = document.createElement('div');
    el.className = `toast ${type}`;

    const iconSpan = document.createElement('span');
    iconSpan.className = 'toast-icon';
    iconSpan.innerHTML = iconHtml(icons[type] || 'info');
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
