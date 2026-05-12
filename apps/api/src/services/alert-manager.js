import { sendToUser } from './push.js';

export async function checkAlerts(db, tankId, measurement, logger) {
    const rules = await db
        .selectFrom('alert_rules')
        .selectAll()
        .where('tank_id', '=', Number(tankId))
        .where('active', '=', true)
        .execute();

    if (!rules.length) return;

    const tank = await db
        .selectFrom('tanks')
        .select(['id', 'name', 'owner_user_id'])
        .where('id', '=', Number(tankId))
        .executeTakeFirst();

    if (!tank) return;

    for (const rule of rules) {
        const value = measurement[rule.param];
        if (value === null || value === undefined) continue;

        let triggered = false;
        let message = '';

        if (rule.condition === 'above' && value > Number(rule.threshold)) {
            triggered = true;
            message = `${rule.param.toUpperCase()} ist mit ${value} über dem Limit (${rule.threshold}).`;
        } else if (rule.condition === 'below' && value < Number(rule.threshold)) {
            triggered = true;
            message = `${rule.param.toUpperCase()} ist mit ${value} unter dem Limit (${rule.threshold}).`;
        } else if (rule.condition === 'trend_up' || rule.condition === 'trend_down') {
            const isTrend = await checkTrend(db, tankId, rule.param, rule.condition === 'trend_up', rule.window_n);
            if (isTrend) {
                triggered = true;
                message = `Der Trend für ${rule.param.toUpperCase()} geht gefährlich ${rule.condition === 'trend_up' ? 'nach oben' : 'nach unten'}.`;
            }
        }

        if (triggered) {
            await handleTrigger(db, tank, rule, message, logger);
        }
    }
}

async function checkTrend(db, tankId, param, up, windowN) {
    const history = await db
        .selectFrom('measurements')
        .select(param)
        .where('tank_id', '=', Number(tankId))
        .where(param, 'is not', null)
        .orderBy('taken_at', 'desc')
        .limit(windowN)
        .execute();

    if (history.length < windowN) return false;

    // Wir brauchen die Werte in zeitlicher Reihenfolge (alt -> neu) zum Vergleichen
    const values = history.map(h => Number(h[param])).reverse();

    for (let i = 1; i < values.length; i++) {
        if (up && values[i] <= values[i-1]) return false;
        if (!up && values[i] >= values[i-1]) return false;
    }
    return true;
}

async function handleTrigger(db, tank, rule, message, logger) {
    // Cooldown prüfen
    const now = new Date();
    if (rule.last_triggered_at) {
        const diffMin = (now - new Date(rule.last_triggered_at)) / (1000 * 60);
        if (diffMin < rule.cooldown_minutes) return;
    }

    // Push senden
    const payload = {
        title: `Alert: ${tank.name}`,
        body: message,
        url: `/?tank=${tank.id}&tab=history`,
        tag: `aqualog-alert-${rule.id}`,
        data: { type: 'alert', ruleId: Number(rule.id) }
    };

    try {
        const result = await sendToUser(db, tank.owner_user_id, payload, logger);
        if (result.sent > 0) {
            await db.updateTable('alert_rules')
                .set({ last_triggered_at: now })
                .where('id', '=', rule.id)
                .execute();
            logger?.info({ ruleId: rule.id, tankId: tank.id }, 'Alert ausgelöst und Push gesendet');
        }
    } catch (err) {
        logger?.error({ err, ruleId: rule.id }, 'Fehler beim Alert-Push');
    }
}
