import { $ } from '../../core/dom.js';
import { api } from '../../core/api.js';
import { openModal } from '../../ui/modal.js';
import { toast } from '../../ui/toast.js';
import { renderReminderWidget } from './index.js';
import { iconHtml } from '../../ui/icons.js';

export async function openReminderModal() {
    try {
        const reminders = await api.get('/api/reminders');
        renderList(reminders);
    } catch (err) {
        toast.error('Konnte Erinnerungen nicht laden.');
    }
}

function renderList(reminders) {
    const html = `
        <div class="reminder-manager">
            <div class="manager-header">
                <button class="btn btn-sm btn-primary" id="btnCreateReminder">+ Neu</button>
            </div>
            <div class="manager-list">
                ${reminders.length === 0 ? '<p class="empty">Keine Erinnerungen.</p>' : reminders.map(r => `
                    <div class="manager-item ${r.active ? '' : 'inactive'}">
                        <div class="item-info">
                            <strong>${r.label}</strong>
                            <span>Nächste: ${new Date(r.nextFireAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</span>
                        </div>
                        <div class="item-actions">
                            <button class="btn-icon btn-delete" data-id="${r.id}" title="Löschen">${iconHtml('trash')}</button>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    openModal({
        title: 'Erinnerungen verwalten',
        customHTML: html,
        confirmText: 'Fertig',
        cancelText: 'Schließen'
    });

    $('btnCreateReminder').addEventListener('click', () => renderForm());

    document.querySelectorAll('.btn-delete').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.dataset.id;
            if (confirm('Erinnerung wirklich löschen?')) {
                await api.delete(`/api/reminders/${id}`);
                const updated = await api.get('/api/reminders');
                renderList(updated);
                renderReminderWidget();
            }
        });
    });
}

async function renderForm() {
    let cloudTankId = null;
    try {
        const tanks = await api.get('/api/tanks');
        if (tanks.length) cloudTankId = tanks[0].id;
    } catch { /* offline oder nicht eingeloggt – bleibt null */ }
    const html = `
        <form id="reminderForm" class="form-stack">
            <div class="form-group">
                <label>Was?</label>
                <select name="kind" required>
                    <option value="water_change">Wasserwechsel</option>
                    <option value="test">Wassertest</option>
                    <option value="filter_clean">Filterreinigung</option>
                    <option value="fertilize">Düngen</option>
                    <option value="custom">Individuell</option>
                </select>
            </div>
            <div class="form-group">
                <label>Bezeichnung</label>
                <input type="text" name="label" placeholder="z.B. Nitrit messen" required maxlength="120">
            </div>
            <div class="form-group">
                <label>Rhythmus</label>
                <select name="rule" id="ruleSelect" required>
                    <option value="interval">Alle X Tage</option>
                    <option value="weekday">Bestimmte Wochentage</option>
                    <option value="once">Einmalig</option>
                </select>
            </div>

            <div id="ruleConfig">
                <!-- Dynamisch -->
            </div>

            <div class="form-group">
                <label>Uhrzeit</label>
                <input type="time" name="time" value="09:00" required>
            </div>
        </form>
    `;

    openModal({
        title: 'Neue Erinnerung',
        customHTML: html,
        confirmText: 'Speichern',
        onConfirm: async () => {
            const form = $('reminderForm');
            if (!form.reportValidity()) return false;

            const formData = new FormData(form);
            const data = {
                kind: formData.get('kind'),
                label: formData.get('label'),
                tankId: cloudTankId,
                schedule: {
                    rule: formData.get('rule'),
                    time: formData.get('time')
                }
            };

            const rule = formData.get('rule');
            if (rule === 'interval') {
                data.schedule.intervalDays = Number(formData.get('intervalDays'));
            } else if (rule === 'once') {
                data.schedule.at = new Date(formData.get('onceDate') + 'T' + formData.get('time')).toISOString();
            } else if (rule === 'weekday') {
                data.schedule.weekdays = Array.from(form.querySelectorAll('input[name="weekdays"]:checked')).map(i => Number(i.value));
                if (data.schedule.weekdays.length === 0) {
                    toast.error('Bitte mind. einen Wochentag wählen.');
                    return false;
                }
            }

            try {
                await api.post('/api/reminders', data);
                toast.success('Erinnerung erstellt.');
                renderReminderWidget();
                const reminders = await api.get('/api/reminders');
                renderList(reminders);
            } catch (err) {
                toast.error(err.message || 'Fehler beim Speichern.');
                return false;
            }
        }
    });

    $('ruleSelect').addEventListener('change', (e) => updateRuleConfig(e.target.value));
    updateRuleConfig('interval');
}

function updateRuleConfig(rule) {
    const container = $('ruleConfig');
    if (rule === 'interval') {
        container.innerHTML = `
            <div class="form-group">
                <label>Alle wie viele Tage?</label>
                <input type="number" name="intervalDays" value="7" min="1" max="365" required>
            </div>
        `;
    } else if (rule === 'once') {
        container.innerHTML = `
            <div class="form-group">
                <label>Datum</label>
                <input type="date" name="onceDate" required min="${new Date().toISOString().split('T')[0]}">
            </div>
        `;
    } else if (rule === 'weekday') {
        const days = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
        container.innerHTML = `
            <div class="form-group">
                <label>Wochentage</label>
                <div class="weekday-picker">
                    ${days.map((d, i) => `
                        <label class="check-pill">
                            <input type="checkbox" name="weekdays" value="${i}">
                            <span>${d}</span>
                        </label>
                    `).join('')}
                </div>
            </div>
        `;
    }
}
