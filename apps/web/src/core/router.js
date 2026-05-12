import { $, qsa, qs } from './dom.js';
import { renderChart } from '../features/charts/index.js';
import { isTutorialActive } from '../features/tutorial/state.js';
import { renderToolsGrid } from '../features/tools/index.js';
import { renderGallery } from '../features/photos/index.js';

export function switchTab(name, opts = {}) {
    const tabs = qsa('.tab-btn');
    tabs.forEach(b => {
        const active = b.dataset.tab === name;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
        b.setAttribute('tabindex', active ? '0' : '-1');
    });
    qsa('.tab-panel').forEach(p => {
        p.classList.toggle('active', p.id === 'tab-' + name);
    });
    const showFab = (name === 'overview' || name === 'history') && !isTutorialActive();
    $('fab').classList.toggle('hidden', !showFab);

    if (name === 'history') setTimeout(renderChart, 50);
    if (name === 'tools') renderToolsGrid();
    if (name === 'photos') renderGallery();

    if (!opts.noScroll) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

export function initTabs() {
    const nav = qs('.tab-nav[role="tablist"]');
    if (!nav) return;

    nav.addEventListener('keydown', e => {
        const tabs = qsa('.tab-btn', nav);
        const index = tabs.indexOf(document.activeElement);
        if (index === -1) return;

        let next = -1;
        if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;

        if (next !== -1) {
            e.preventDefault();
            tabs[next].focus();
            switchTab(tabs[next].dataset.tab);
        }
    });
}
