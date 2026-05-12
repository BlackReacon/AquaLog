import { tankSchemas } from '@aqualog/shared';
import { buildLogRoutes } from './_log-factory.js';

function toPublic(row) {
    return {
        id: Number(row.id),
        tankId: Number(row.tank_id),
        occurredAt: row.occurred_at instanceof Date ? row.occurred_at.toISOString() : String(row.occurred_at),
        action: row.action,
        speciesId: row.species_id !== null ? Number(row.species_id) : null,
        customName: row.custom_name ?? null,
        count: Number(row.count),
        notes: row.notes ?? null
    };
}

function toRow(data, tankId) {
    return {
        tank_id: tankId,
        occurred_at: data.occurredAt ? new Date(data.occurredAt) : undefined,
        action: data.action,
        species_id: data.speciesId ?? null,
        custom_name: data.customName ?? null,
        count: data.count,
        notes: data.notes ?? null
    };
}

export const { nested, flat } = buildLogRoutes({
    table: 'stock_events',
    urlSegment: 'stock-events',
    timestampColumn: 'occurred_at',
    createSchema: tankSchemas.stockEventSchema,
    updateSchema: tankSchemas.stockEventSchema.partial(),
    toRow,
    toPublic
});
