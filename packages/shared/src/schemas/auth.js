import { z } from 'zod';

export const userMode = z.enum(['home', 'breeder', 'club']);

export const registerSchema = z.object({
    email: z.string().email().max(254).toLowerCase().trim(),
    password: z.string().min(10).max(200),
    displayName: z.string().min(1).max(80).trim(),
    mode: userMode.default('home'),
    locale: z.string().min(2).max(10).default('de')
});

export const loginSchema = z.object({
    email: z.string().email().max(254).toLowerCase().trim(),
    password: z.string().min(1).max(200)
});

export const meSchema = z.object({
    id: z.number().int().positive(),
    email: z.string().email(),
    displayName: z.string(),
    mode: userMode,
    locale: z.string(),
    createdAt: z.string()
});
