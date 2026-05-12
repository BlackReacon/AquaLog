import { $ } from '../../core/dom.js';
import { api } from '../../core/api.js';
import { toast } from '../../ui/toast.js';
import { checkPushSubscription, subscribeToPush } from '../../core/push-client.js';
import { openReminderModal } from './form.js';
import { iconHtml } from '../../ui/icons.js';

export async function renderReminderWidget() {
    const container = $('reminderWidget');
    if (!container) return;

    try {
        const reminders = await api.get('/api/reminders');
        const active = reminders.filter(r => r.active);

        if (active.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <p>Keine aktiven Erinnerungen.</p>
                    <button class="btn btn-sm" id="btnNewReminder">Anlegen</button>
                </div>
            `;
            $('btnNewReminder')?.addEventListener('click', () => openReminderModal());
            return;
        }

        const listHtml = active.slice(0, 3).map(r => `
            <div class="reminder-mini-item">
                <span class="reminder-icon">${iconHtml(getKindIcon(r.kind))}</span>
                <span class="reminder-label">${r.label}</span>
                <span class="reminder-date">${formatDue(r.nextFireAt)}</span>
            </div>
        `).join('');

        container.innerHTML = `
            <div class="reminder-list">
                ${listHtml}
                <button class="btn btn-ghost btn-xs" id="btnManageReminders">Verwalten</button>
            </div>
        `;

        $('btnManageReminders')?.addEventListener('click', () => openReminderModal());

    } catch (err) {
        console.error('Failed to load reminders:', err);
        container.innerHTML = '<p class="error">Fehler beim Laden.</p>';
    }
}

export async function renderPushBanner() {
    const container = $('pushBanner');
    if (!container) return;

    const { supported, active } = await checkPushSubscription();
    if (!supported || active) {
        container.style.display = 'none';
        return;
    }

    container.innerHTML = `
        <div class="banner">
            <span class="icon-with-text">${iconHtml('bell')}<span>Aktiviere Push-Nachrichten für deine Erinnerungen!</span></span>
            <button class="btn btn-sm btn-primary" id="btnEnablePush">Aktivieren</button>
        </div>
    `;

    $('btnEnablePush')?.addEventListener('click', async () => {
        const success = await subscribeToPush();
        if (success) container.style.display = 'none';
    });
}

function getKindIcon(kind) {
    const icons = {
        water_change: 'water',
        test: 'measurement',
        filter_clean: 'settings',
        fertilize: 'leaf',
        custom: 'bell'
    };
    return icons[kind] || 'bell';
}

function formatDue(dateStr) {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = date - now;
    
    if (diff < 0) return 'Fällig!';
    
    const hours = Math.round(diff / (1000 * 60 * 60));
    if (hours < 24) return `in ${hours}h`;
    
    const days = Math.round(hours / 24);
    if (days === 1) return 'morgen';
    return `in ${days} Tagen`;
}
