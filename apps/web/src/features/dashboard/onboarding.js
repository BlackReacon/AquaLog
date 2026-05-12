import { $ } from '../../core/dom.js';
import { getState } from '../../core/state.js';

export function renderOnboarding() {
    const state = getState();
    const totalEntries = state.tanks.reduce((n, t) => n + t.entries.length, 0);
    const onb = $('onboarding');
    const dash = $('dashboard');
    const wc = $('waterChangeCard');
    const reminders = $('reminderCard');
    const monthly = $('monthlyStats');
    const fab = $('fab');
    if (totalEntries === 0) {
        onb.hidden = false;
        dash.hidden = true;
        wc.hidden = true;
        reminders.hidden = true;
        if (monthly) monthly.hidden = true;
        if (fab) {
            fab.hidden = true;
            fab.classList.add('hidden');
        }
    } else {
        onb.hidden = true;
        dash.hidden = false;
        wc.hidden = false;
        reminders.hidden = false;
        if (fab) {
            fab.hidden = false;
            fab.classList.remove('hidden');
        }
    }
}
