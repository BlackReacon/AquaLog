const PATHS = {
    add: '<path d="M12 5v14M5 12h14"/>',
    animal: '<path d="M4 12c2.3-3 6.1-4.8 10.2-4.8 2.2 0 4.3.6 5.8 1.8l-2 3 2 3c-1.5 1.2-3.6 1.8-5.8 1.8C10.1 16.8 6.3 15 4 12Z"/><path d="M4 12 2 9.5v5L4 12Z"/><path d="M14 8.2c.8 1 .8 6.6 0 7.6"/><circle cx="17" cy="11" r=".7" fill="currentColor" stroke="none"/>',
    aquarium: '<path d="M4 6h16v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6Z"/><path d="M4 10h16"/><path d="M8 15c1.4-1.8 4-1.8 5.4 0 1-1.2 2.7-1.4 4-.4"/><path d="M8 18c1-2 1-4 0-6M16 18c-1-2-1-4 0-6"/>',
    arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    arrowRight: '<path d="m12 5 7 7-7 7"/><path d="M5 12h14"/>',
    bell: '<path d="M18 9a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21h4"/>',
    briefcase: '<path d="M10 6V5a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v1"/><path d="M4 7h16v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/><path d="M4 12h16"/>',
    calendar: '<path d="M7 3v4M17 3v4"/><path d="M4 7h16v13H4z"/><path d="M4 11h16"/>',
    camera: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.2"/>',
    chart: '<path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 16v-5M12 16V8M16 16v-8"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronUp: '<path d="m18 15-6-6-6 6"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.2-1.7A5 5 0 0 0 7 18Z"/>',
    database: '<ellipse cx="12" cy="5" rx="7" ry="3"/><path d="M5 5v6c0 1.7 3.1 3 7 3s7-1.3 7-3V5"/><path d="M5 11v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    egg: '<path d="M12 21c4 0 7-3.3 7-7.5S15.5 3 12 3 5 9.3 5 13.5 8 21 12 21Z"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="m8 8 8 8M16 8l-8 8"/>',
    export: '<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 15v4h14v-4"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/>',
    folder: '<path d="M3 7h7l2 2h9v10H3z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.7 9a2.5 2.5 0 1 1 4.3 1.8c-.9.8-2 1.4-2 3.2"/><path d="M12 17.5h.01"/>',
    history: '<path d="M4 12a8 8 0 1 0 2.3-5.7"/><path d="M4 5v5h5"/><path d="M12 8v5l3 2"/>',
    import: '<path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M5 15v4h14v-4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 10v7"/><path d="M12 7h.01"/>',
    key: '<circle cx="8" cy="14" r="3"/><path d="m10.5 11.5 7-7L20 7l-2 2 2 2-2 2-2-2-2 2"/>',
    leaf: '<path d="M5 19c9 0 14-5 14-14C10 5 5 10 5 19Z"/><path d="M5 19c3-5 7-8 13-10"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    login: '<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M14 4h5v16h-5"/>',
    logout: '<path d="M14 17l5-5-5-5"/><path d="M19 12H8"/><path d="M10 4H5v16h5"/>',
    measurement: '<path d="M9 3h6v6l4 8a3 3 0 0 1-2.7 4H7.7A3 3 0 0 1 5 17l4-8V3Z"/><path d="M9 9h6"/><path d="M7 16h10"/>',
    minus: '<path d="M5 12h14"/>',
    moon: '<path d="M21 13.5A8.5 8.5 0 0 1 10.5 3 7 7 0 1 0 21 13.5Z"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    photo: '<path d="M4 5h16v14H4z"/><path d="m4 16 5-5 4 4 2-2 5 5"/><circle cx="15.5" cy="9" r="1.5"/>',
    plant: '<path d="M12 21V9"/><path d="M12 13C7 13 5 10 5 5c5 0 7 3 7 8Z"/><path d="M12 15c5 0 7-3 7-8-5 0-7 3-7 8Z"/>',
    ruler: '<path d="M4 17 17 4l3 3L7 20z"/><path d="m8 17-1-1M11 14l-1-1M14 11l-1-1M17 8l-1-1"/>',
    save: '<path d="M5 3h12l2 2v16H5z"/><path d="M8 3v6h8"/><path d="M8 21v-7h8v7"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/>',
    settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="M4 12h2M18 12h2M12 4v2M12 18v2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
    spark: '<path d="M12 3 9.5 9.5 3 12l6.5 2.5L12 21l2.5-6.5L21 12l-6.5-2.5L12 3Z"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    temperature: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0Z"/><path d="M12 8v7"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M7 7l1 14h8l1-14"/><path d="M10 11v6M14 11v6"/>',
    upload: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 15v4h14v-4"/>',
    warning: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5"/><path d="M12 17h.01"/>',
    water: '<path d="M12 3s6 6.2 6 11a6 6 0 0 1-12 0c0-4.8 6-11 6-11Z"/><path d="M9 15a3 3 0 0 0 4 2.8"/>',
    wind: '<path d="M4 8h10a2 2 0 1 0-2-2"/><path d="M4 12h16"/><path d="M4 16h10a2 2 0 1 1-2 2"/>',
};

const ALIASES = {
    algae: 'leaf',
    co2: 'wind',
    dashboard: 'chart',
    danger: 'error',
    fish: 'animal',
    gallery: 'camera',
    invert: 'animal',
    tools: 'briefcase',
    trend: 'history',
    wc: 'water',
};

export function iconHtml(name, { label = '', className = '' } = {}) {
    const key = ALIASES[name] || name;
    const path = PATHS[key] || PATHS.info;
    const aria = label ? ` role="img" aria-label="${escapeAttr(label)}"` : ' aria-hidden="true"';
    const cls = `app-icon${className ? ` ${className}` : ''}`;
    return `<svg class="${cls}"${aria} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
}

export function createIcon(name, options = {}) {
    const wrap = document.createElement('span');
    wrap.innerHTML = iconHtml(name, options);
    return wrap.firstElementChild;
}

export function hydrateIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach(el => {
        if (el.dataset.iconHydrated === '1') return;
        el.innerHTML = iconHtml(el.dataset.icon);
        el.dataset.iconHydrated = '1';
    });
}

export function iconLabel(name, text) {
    return `${iconHtml(name)}<span>${escapeHtml(text)}</span>`;
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function escapeAttr(s) {
    return escapeHtml(s);
}
