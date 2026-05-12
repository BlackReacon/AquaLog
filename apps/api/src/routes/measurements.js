import { tankSchemas } from '@aqualog/shared';
import { buildLogRoutes } from './_log-factory.js';
import { checkAlerts } from '../services/alert-manager.js';

const numField = v => (v === null || v === undefined ? null : Number(v));

function toPublic(row) {
    return {
        id: Number(row.id),
        tankId: Number(row.tank_id),
        takenAt: row.taken_at instanceof Date ? row.taken_at.toISOString() : String(row.taken_at),
        temp: numField(row.temp),
        ph:   numField(row.ph),
        kh:   numField(row.kh),
        gh:   numField(row.gh),
        no2:  numField(row.no2),
        no3:  numField(row.no3),
        nh4:  numField(row.nh4),
        co2:  numField(row.co2),
        notes: row.notes ?? null
    };
}

function toRow(data, tankId) {
    return {
        tank_id: tankId,
        taken_at: data.takenAt ? new Date(data.takenAt) : undefined,
        temp: data.temp ?? null,
        ph:   data.ph   ?? null,
        kh:   data.kh   ?? null,
        gh:   data.gh   ?? null,
        no2:  data.no2  ?? null,
        no3:  data.no3  ?? null,
        nh4:  data.nh4  ?? null,
        co2:  data.co2  ?? null,
        notes: data.notes ?? null
    };
}

export const { nested, flat } = buildLogRoutes({
    table: 'measurements',
    timestampColumn: 'taken_at',
    createSchema: tankSchemas.measurementSchema,
    updateSchema: tankSchemas.measurementSchema.partial(),
    toRow,
    toPublic,
    onAfterInsert: checkAlerts
});
