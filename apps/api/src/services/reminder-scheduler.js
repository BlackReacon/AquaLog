// Berechnet die nächste Auslösung eines Reminders aus seinem
// schedule-JSON. Unterstützte Formen:
//
//   { rule: 'interval', intervalDays: 7, time: '09:00' }
//     → alle N Tage zur lokalen Uhrzeit
//
//   { rule: 'weekday', weekdays: [1,4], time: '18:30' }
//     → bestimmte Wochentage (0=Sonntag bis 6=Samstag)
//
//   { rule: 'once', at: '2026-05-12T09:00:00Z' }
//     → Einmal-Reminder (deaktiviert sich nach Auslösung)
import cron from 'node-cron';
import { sendToUser } from './push.js';

const TZ_OFFSET_MINUTES = 0; // wir rechnen in UTC; lokale Zeit kommt aus Schedule.time

export function computeNextFireAt(schedule, fromDate = new Date()) {
    const s = typeof schedule === 'string' ? safeParse(schedule) : schedule;
    if (!s || !s.rule) return null;

    if (s.rule === 'once') {
        const t = new Date(s.at);
        return isNaN(t.getTime()) ? null : (t > fromDate ? t : null);
    }

    if (s.rule === 'interval') {
        const intervalDays = Math.max(1, Number(s.intervalDays) || 7);
        const [hh, mm] = parseTime(s.time);
        // Ab heute zur Uhrzeit; falls schon vorbei: in `intervalDays` Tagen
        const next = new Date(fromDate);
        next.setUTCHours(hh, mm, 0, 0);
        if (next <= fromDate) {
            next.setUTCDate(next.getUTCDate() + intervalDays);
        }
        return next;
    }

    if (s.rule === 'weekday') {
        const days = (s.weekdays || []).map(Number).filter(d => d >= 0 && d <= 6);
        if (!days.length) return null;
        const [hh, mm] = parseTime(s.time);
        for (let offset = 0; offset < 14; offset++) {
            const probe = new Date(fromDate);
            probe.setUTCDate(probe.getUTCDate() + offset);
            probe.setUTCHours(hh, mm, 0, 0);
            if (probe > fromDate && days.includes(probe.getUTCDay())) {
                return probe;
            }
        }
        return null;
    }

    return null;
}

function parseTime(s) {
    if (typeof s !== 'string') return [9, 0];
    const m = s.match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return [9, 0];
    return [Math.min(23, +m[1]), Math.min(59, +m[2])];
}

function safeParse(s) {
    try { return JSON.parse(s); } catch { return null; }
}

export function fireMessage(reminder) {
    return {
        title: '⏰ AquaLog – Erinnerung',
        body: reminder.label,
        url: '/?reminder=' + reminder.id,
        tag: 'aqualog-reminder-' + reminder.id,
        data: { type: 'reminder', id: Number(reminder.id) }
    };
}

// Cron-Tick: holt fällige Reminders, sendet Push, aktualisiert next_fire_at.
export async function tickReminders(db, logger) {
    const due = await db
        .selectFrom('reminders')
        .selectAll()
        .where('active', '=', true)
        .where('next_fire_at', '<=', new Date())
        .execute();

    if (!due.length) return { processed: 0 };
    let pushed = 0;
    let deactivated = 0;

    for (const r of due) {
        try {
            const result = await sendToUser(db, r.user_id, fireMessage(r), logger);
            pushed += result.sent;
        } catch (err) {
            logger?.warn?.({ err, reminderId: r.id }, 'Reminder-Push fehlgeschlagen');
        }

        const schedule = parseSchedule(r.schedule_json);
        const next = schedule ? computeNextFireAt(schedule, new Date()) : null;

        if (!next || schedule?.rule === 'once') {
            await db.updateTable('reminders')
                .set({ last_fired_at: new Date(), active: false })
                .where('id', '=', r.id).execute();
            deactivated++;
        } else {
            await db.updateTable('reminders')
                .set({ last_fired_at: new Date(), next_fire_at: next })
                .where('id', '=', r.id).execute();
        }
    }
    return { processed: due.length, pushed, deactivated };
}

function parseSchedule(raw) {
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    return safeParse(raw);
}

export function startReminderCron(db, schedule, logger) {
    const task = cron.schedule(schedule, async () => {
        try {
            const out = await tickReminders(db, logger);
            if (out.processed > 0) {
                logger?.info?.(out, 'Reminder-Tick');
            }
        } catch (err) {
            logger?.error?.({ err }, 'Reminder-Tick fehlgeschlagen');
        }
    }, { scheduled: true });
    return () => task.stop();
}
