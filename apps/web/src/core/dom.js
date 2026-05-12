export const $ = id => document.getElementById(id);
export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/**
 * Traps focus within an element (useful for modals/overlays).
 * Returns a cleanup function to remove the listener.
 */
export function trapFocus(container) {
    const focusableSelector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const handleKeyDown = (e) => {
        if (e.key !== 'Tab') return;

        const focusableElements = Array.from(container.querySelectorAll(focusableSelector));
        if (focusableElements.length === 0) return;

        const first = focusableElements[0];
        const last = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
            if (document.activeElement === first) {
                e.preventDefault();
                last.focus();
            }
        } else {
            if (document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    };

    container.addEventListener('keydown', handleKeyDown);
    return () => container.removeEventListener('keydown', handleKeyDown);
}

/**
 * Binds an Escape key listener to an element or document.
 */
export function bindEscape(callback, target = document) {
    const handleKeyDown = (e) => {
        if (e.key === 'Escape') callback(e);
    };
    target.addEventListener('keydown', handleKeyDown);
    return () => target.removeEventListener('keydown', handleKeyDown);
}
