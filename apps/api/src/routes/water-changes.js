import { tankSchemas } from '@aqualog/shared';
import { buildLogRoutes } from './_log-factory.js';

function toPublic(row) {
    return {
        id: Number(row.id),
        tankId: Number(row.tank_id),
        changedAt: row.changed_at instanceof Date ? row.changed_at.toISOString() : String(row.changed_at),
        percent: Number(row.percent),
        volumeL: row.volume_l !== null ? Number(row.volume_l) : null,
        notes: row.notes ?? null
    };
}

function toRow(data, tankId) {
    return {
        tank_id: tankId,
        changed_at: data.changedAt ? new Date(data.changedAt) : undefined,
        percent: data.percent,
        volume_l: data.volumeL ?? null,
        notes: data.notes ?? null
    };
}

export const { nested, flat } = buildLogRoutes({
    table: 'water_changes',
    urlSegment: 'water-changes',
    timestampColumn: 'changed_at',
    createSchema: tankSchemas.waterChangeSchema,
    updateSchema: tankSchemas.waterChangeSchema.partial(),
    toRow,
    toPublic
});
