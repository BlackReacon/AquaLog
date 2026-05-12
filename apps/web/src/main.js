// AquaLog v2.0 — Sprint 1 Phase B + Sprint 3 Phase B
// Orchestrator: lädt alle Module und startet die App nach DOMContentLoaded.
import { initTheme } from './core/theme.js';
import { registerSW } from './core/sw-register.js';
import { bindEvents } from './core/events.js';
import { refreshAll } from './core/refresh.js';
import { bootstrapSession } from './core/session.js';
import { hydrateIcons } from './ui/icons.js';
import { initTabs } from './core/router.js';

document.addEventListener('DOMContentLoaded', async () => {
    initTheme();
    registerSW();
    bindEvents();
    initTabs();
    hydrateIcons();
    refreshAll();

    // Session-Reattach im Hintergrund. Fehler werden geschluckt, damit
    // Offline-/Backend-down-Szenarien die App nicht blockieren.
    bootstrapSession().catch(() => { /* offline ok */ });
});
