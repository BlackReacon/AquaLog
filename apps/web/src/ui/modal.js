import { $, trapFocus, bindEscape } from '../core/dom.js';

let modalConfirmHandler = null;
let modalTriggerEl = null;
let trapCleanup = null;
let escapeCleanup = null;

export function openModal({
    title,
    body = '',
    customHTML = '',
    confirmText = 'OK',
    cancelText = 'Abbrechen',
    confirmClass = 'btn-primary',
    onConfirm = null
}) {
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
    requestAnimationFrame(() => {
        const bd = $('modal').querySelector('.modal-backdrop');
        if (bd) bd.style.opacity = '1';
        const mc = $('modal').querySelector('.modal-content');
        if (mc) { mc.style.opacity = '1'; mc.style.transform = 'translateY(0) scale(1)'; }
    });

    cBtn.onclick = () => {
        if (modalConfirmHandler) {
            const r = modalConfirmHandler();
            if (r === false) return;
        }
        closeModal();
    };
    xBtn.onclick = () => closeModal();

    // Focus trap & Escape binding
    if (trapCleanup) trapCleanup();
    if (escapeCleanup) escapeCleanup();
    trapCleanup = trapFocus($('modal'));
    escapeCleanup = bindEscape(() => closeModal());

    setTimeout(() => {
        const inp = $('modalCustom').querySelector('input, select, textarea');
        if (inp) inp.focus();
        else cBtn.focus();
    }, 50);
}

export function closeModal() {
    const bd = $('modal').querySelector('.modal-backdrop');
    if (bd) bd.style.opacity = '';
    const mc = $('modal').querySelector('.modal-content');
    if (mc) { mc.style.opacity = ''; mc.style.transform = ''; }
    $('modal').hidden = true;
    $('modalCustom').innerHTML = '';
    modalConfirmHandler = null;
    if (trapCleanup) { trapCleanup(); trapCleanup = null; }
    if (escapeCleanup) { escapeCleanup(); escapeCleanup = null; }
    if (modalTriggerEl) { modalTriggerEl.focus(); modalTriggerEl = null; }
}

export function bindModalKeyboard() {
    // Deprecated: Focus trap is now handled in openModal/closeModal
}

