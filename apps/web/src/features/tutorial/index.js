import { activeTank, saveState } from '../../core/state.js';
import { switchTab } from '../../core/router.js';
import { refreshAll } from '../../core/refresh.js';
import { TUTORIAL_STEPS } from './steps.js';
import { isTutorialActive, setTutorialActive } from './state.js';
import { iconHtml } from '../../ui/icons.js';
import { $, qs, trapFocus, bindEscape } from '../../core/dom.js';

let tutorialStep = 0;
let tutorialResizeHandler = null;
let tutorialScrollHandler = null;
let tutorialResizeObserver = null;
let tutorialCurrentTarget = null;
let tutorialSavedEntries = null;
let trapCleanup = null;
let escapeCleanup = null;
let modalTriggerEl = null;

function injectDemoData() {
    const tank = activeTank();
    tutorialSavedEntries = deepClone(tank.entries);

    const today = todayISO();
    const yesterday = new Date(Date.now() - 3 * 86400000).toISOString().split('T')[0];
    const lastWeek = new Date(Date.now() - 8 * 86400000).toISOString().split('T')[0];

    tank.entries = [
        {
            id: '__demo_measurement_1__', type: 'measurement',
            date: today,
            temp: 25.5, ph: 7.2, kh: 6, gh: 10,
            no2: 0.05, no3: 15, nh4: 0.02, co2: 22,
            notes: 'Beispiel-Messung (Tutorial)',
            timestamp: Date.now()
        },
        {
            id: '__demo_measurement_2__', type: 'measurement',
            date: lastWeek,
            temp: 26.1, ph: 7.0, kh: 5, gh: 9,
            no2: 0.08, no3: 20, nh4: 0.03, co2: 20,
            notes: '',
            timestamp: Date.now() - 8 * 86400000
        },
        {
            id: '__demo_wc__', type: 'wc',
            date: yesterday,
            wcPercent: 30, notes: '',
            timestamp: Date.now() - 3 * 86400000
        }
    ];
    saveState();
    refreshAll();
}

function removeDemoData() {
    const tank = activeTank();
    if (tutorialSavedEntries !== null) {
        tank.entries = tutorialSavedEntries;
        tutorialSavedEntries = null;
        saveState();
        refreshAll();
    }
}

export function startTutorial(step = 0) {
    modalTriggerEl = document.activeElement;
    tutorialStep = step;
    setTutorialActive(true);
    document.body.classList.add('tutorial-active');
    $('tutorial').hidden = false;
    $('tutorial').removeAttribute('aria-hidden');
    $('fab').classList.add('hidden');

    injectDemoData();

    renderTutorialStep();
    bindTutorialEvents();

    if (trapCleanup) trapCleanup();
    if (escapeCleanup) escapeCleanup();
    trapCleanup = trapFocus($('tutorialCard'));
    escapeCleanup = bindEscape(() => stopTutorial());

    tutorialResizeHandler = () => repositionCurrent();
    tutorialScrollHandler = () => repositionCurrent();
    window.addEventListener('resize', tutorialResizeHandler);
    window.addEventListener('scroll', tutorialScrollHandler, { passive: true });
}

function bindTutorialEvents() {
    $('tutorialClose').onclick = stopTutorial;
    $('tutorialNext').onclick = () => {
        if (tutorialStep < TUTORIAL_STEPS.length - 1) {
            tutorialStep++;
            renderTutorialStep();
        } else {
            stopTutorial();
        }
    };
    $('tutorialBack').onclick = () => {
        if (tutorialStep > 0) {
            tutorialStep--;
            renderTutorialStep();
        }
    };
}

function stopTutorial() {
    setTutorialActive(false);
    document.body.classList.remove('tutorial-active');
    $('tutorial').hidden = true;
    $('tutorial').setAttribute('aria-hidden', 'true');
    clearSpotlight();
    if (trapCleanup) { trapCleanup(); trapCleanup = null; }
    if (escapeCleanup) { escapeCleanup(); escapeCleanup = null; }
    if (tutorialResizeHandler) window.removeEventListener('resize', tutorialResizeHandler);
    if (tutorialScrollHandler) window.removeEventListener('scroll', tutorialScrollHandler);
    if (tutorialResizeObserver) { tutorialResizeObserver.disconnect(); tutorialResizeObserver = null; }
    tutorialResizeHandler = null;
    tutorialScrollHandler = null;
    tutorialCurrentTarget = null;

    removeDemoData();
    switchTab('overview');

    const activeTab = qs('.tab-btn.active')?.dataset.tab;
    if (activeTab === 'overview' || activeTab === 'history') {
        $('fab').classList.remove('hidden');
    }
    if (modalTriggerEl) { modalTriggerEl.focus(); modalTriggerEl = null; }
}

function repositionCurrent() {
    if (!isTutorialActive()) return;
    const step = TUTORIAL_STEPS[tutorialStep];
    const effectiveTarget = step.target
        ? (resolveTarget(step.target) ? step.target : resolveTarget('#onboarding') ? '#onboarding' : null)
        : null;
    if (effectiveTarget) {
        updateSpotlightRect(effectiveTarget);
        positionCard(effectiveTarget);
    } else {
        clearSpotlight();
        positionCard(null);
    }
}

function renderTutorialStep() {
    const step = TUTORIAL_STEPS[tutorialStep];
    const total = TUTORIAL_STEPS.length;

    const currentTab = qs('.tab-btn.active')?.dataset.tab;
    const tabChanged = step.tab && currentTab !== step.tab;
    if (step.tab) switchTab(step.tab, { noScroll: true });

    const counterEl = $('tutorialCard').querySelector('.tutorial-counter');
    if (counterEl) counterEl.textContent = `Schritt ${tutorialStep + 1} von ${total}`;

    $('tutorialIcon').innerHTML = iconHtml(step.icon);
    $('tutorialTitle').textContent = step.title;
    $('tutorialText').textContent = step.text;

    const body = $('tutorialCard').querySelector('.tutorial-body');
    const oldTips = body.querySelector('.tutorial-tips');
    if (oldTips) oldTips.remove();
    if (step.tips && step.tips.length) {
        const tipsWrap = document.createElement('div');
        tipsWrap.className = 'tutorial-tips';
        step.tips.forEach(t => {
            const tip = document.createElement('div');
            tip.className = 'tutorial-tip';
            const icon = document.createElement('span');
            icon.className = 'tutorial-tip-icon';
            icon.innerHTML = iconHtml(t.icon);
            const txt = document.createElement('span');
            txt.textContent = t.text;
            tip.appendChild(icon);
            tip.appendChild(txt);
            tipsWrap.appendChild(tip);
        });
        body.appendChild(tipsWrap);
    }

    $('tutorialDots').innerHTML = '';
    TUTORIAL_STEPS.forEach((_, i) => {
        const dot = document.createElement('span');
        dot.className = 'tutorial-dot' +
            (i === tutorialStep ? ' active' : i < tutorialStep ? ' done' : '');
        $('tutorialDots').appendChild(dot);
    });

    $('tutorialBack').style.display = tutorialStep === 0 ? 'none' : '';
    $('tutorialNext').innerHTML = tutorialStep === total - 1
        ? `${iconHtml('check')}<span>Los geht's!</span>`
        : `<span>Weiter</span>${iconHtml('arrowRight')}`;

    if (tutorialResizeObserver) { tutorialResizeObserver.disconnect(); tutorialResizeObserver = null; }
    tutorialCurrentTarget = step.target ? qs(step.target) : null;

    const effectiveTarget = step.target
        ? (resolveTarget(step.target) ? step.target : resolveTarget('#onboarding') ? '#onboarding' : null)
        : null;

    tutorialCurrentTarget = effectiveTarget ? qs(effectiveTarget) : null;

    if (effectiveTarget) {
        const target = qs(effectiveTarget);
        scrollTargetIntoView(target);
        const delay = tabChanged ? 420 : 80;
        setTimeout(() => {
            updateSpotlightRect(effectiveTarget);
            positionCard(effectiveTarget);
        }, delay);
        if ('ResizeObserver' in window) {
            tutorialResizeObserver = new ResizeObserver(() => repositionCurrent());
            tutorialResizeObserver.observe(target);
        }
    } else {
        clearSpotlight();
        const delay = tabChanged ? 320 : 10;
        setTimeout(() => positionCard(null), delay);
    }
}

function isElementVisible(el) {
    if (!el) return false;
    if (el.hidden) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
}

function resolveTarget(selector) {
    if (!selector) return null;
    const el = qs(selector);
    return isElementVisible(el) ? el : null;
}

function scrollTargetIntoView(target) {
    if (!isElementVisible(target)) return;
    const rect = target.getBoundingClientRect();
    const vh = window.innerHeight;
    const stickyTop = 140;
    const desiredTop = stickyTop + 24;
    const desiredCenter = vh / 2;
    const targetCenter = (rect.top + rect.bottom) / 2;

    let scrollDelta = 0;
    if (rect.height + stickyTop + 24 < vh - 100) {
        scrollDelta = targetCenter - Math.max(desiredCenter, stickyTop + rect.height / 2 + 24);
    } else {
        scrollDelta = rect.top - desiredTop;
    }
    if (Math.abs(scrollDelta) > 4) {
        window.scrollBy({ top: scrollDelta, behavior: 'auto' });
    }
}

function updateSpotlightRect(selector) {
    const target = qs(selector);
    const spotlight = $('tutorialSpotlight');
    if (!target) { clearSpotlight(); return; }
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) { clearSpotlight(); return; }
    const pad = 8;
    spotlight.classList.remove('no-spotlight');
    spotlight.style.top    = (rect.top - pad) + 'px';
    spotlight.style.left   = (rect.left - pad) + 'px';
    spotlight.style.width  = (rect.width + pad * 2) + 'px';
    spotlight.style.height = (rect.height + pad * 2) + 'px';
}

function clearSpotlight() {
    $('tutorialSpotlight').classList.add('no-spotlight');
}

function positionCard(selector) {
    const card = $('tutorialCard');
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = card.offsetWidth || 400;
    const cardH = card.offsetHeight || 300;
    const margin = 16;

    const center = () => {
        card.style.top  = Math.max(margin, (vh - cardH) / 2) + 'px';
        card.style.left = Math.max(margin, (vw - cardW) / 2) + 'px';
    };

    if (!selector) { center(); return; }

    const target = qs(selector);
    if (!target) { center(); return; }

    const rect = target.getBoundingClientRect();
    const spotPad = 8;
    const spotBottom = rect.bottom + spotPad;
    const spotTop    = rect.top    - spotPad;
    const spotLeft   = rect.left   - spotPad;
    const spotRight  = rect.right  + spotPad;

    const spaceBelow = vh - spotBottom - margin;
    const spaceAbove = spotTop - margin;
    const spaceRight = vw - spotRight - margin;
    const spaceLeft  = spotLeft - margin;

    let top, left;

    if (spaceBelow >= cardH) {
        top = spotBottom + margin;
        left = Math.max(margin, Math.min(rect.left, vw - cardW - margin));
    } else if (spaceAbove >= cardH) {
        top = spotTop - cardH - margin;
        left = Math.max(margin, Math.min(rect.left, vw - cardW - margin));
    } else if (spaceRight >= cardW) {
        left = spotRight + margin;
        top = Math.max(margin, Math.min(rect.top, vh - cardH - margin));
    } else if (spaceLeft >= cardW) {
        left = spotLeft - cardW - margin;
        top = Math.max(margin, Math.min(rect.top, vh - cardH - margin));
    } else {
        center(); return;
    }

    card.style.top  = Math.max(margin, Math.min(top, vh - cardH - margin)) + 'px';
    card.style.left = Math.max(margin, Math.min(left, vw - cardW - margin)) + 'px';
}
