import { z } from 'zod';

export const profileEnum = z.enum(['freshwater', 'saltwater', 'brackish', 'custom']);

export const tankCreateSchema = z.object({
    name: z.string().min(1).max(80).trim(),
    profile: profileEnum.default('freshwater'),
    volumeL: z.number().positive().max(100000).optional(),
    lengthCm: z.number().positive().max(2000).optional(),
    widthCm: z.number().positive().max(2000).optional(),
    heightCm: z.number().positive().max(2000).optional(),
    substrateL: z.number().nonnegative().max(10000).optional(),
    hardscapeL: z.number().nonnegative().max(10000).optional(),
    setupDate: z.string().date().optional(),
    notes: z.string().max(2000).optional()
});

export const tankUpdateSchema = tankCreateSchema.partial();

const numericParam = z.number().finite().nullable().optional();

export const measurementSchema = z.object({
    takenAt: z.string().datetime(),
    temp: numericParam,
    ph: numericParam,
    kh: numericParam,
    gh: numericParam,
    no2: numericParam,
    no3: numericParam,
    nh4: numericParam,
    co2: numericParam,
    notes: z.string().max(2000).optional()
});

export const waterChangeSchema = z.object({
    changedAt: z.string().datetime(),
    percent: z.number().int().min(1).max(100),
    volumeL: z.number().positive().max(100000).optional(),
    notes: z.string().max(2000).optional()
});

export const stockEventSchema = z.object({
    occurredAt: z.string().datetime(),
    action: z.enum(['add', 'remove']),
    speciesId: z.number().int().positive().optional(),
    customName: z.string().max(120).optional(),
    count: z.number().int().min(1).max(10000),
    notes: z.string().max(2000).optional()
});
