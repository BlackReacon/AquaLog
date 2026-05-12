import { THEME_KEY } from './constants.js';
import { renderChart, hasChart } from '../features/charts/index.js';

export function initTheme() {
    if ((localStorage.getItem(THEME_KEY) || 'dark') === 'light') {
        document.body.classList.add('light-mode');
    }
}

export function toggleTheme() {
    document.body.classList.toggle('light-mode');
    const isLight = document.body.classList.contains('light-mode');
    localStorage.setItem(THEME_KEY, isLight ? 'light' : 'dark');
    if (hasChart()) renderChart();
}
