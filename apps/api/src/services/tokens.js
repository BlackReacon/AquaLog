import { randomBytes, createHash } from 'node:crypto';
import { config } from '../config.js';

export const REFRESH_COOKIE = 'aqualog_rt';
const REFRESH_TOKEN_BYTES = 48; // 384 bits, base64url ~ 64 chars

export function generateRefreshToken() {
    return randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
}

export function hashRefreshToken(token) {
    return createHash('sha256').update(token).digest('hex');
}

export function refreshTokenCookieOptions() {
    const maxAge = config.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60; // sek
    return {
        path: '/api/auth',
        httpOnly: true,
        secure: config.COOKIE_SECURE,
        sameSite: 'lax',
        maxAge,
        signed: true,
        ...(config.COOKIE_DOMAIN ? { domain: config.COOKIE_DOMAIN } : {})
    };
}

export function refreshTokenExpiresAt() {
    return new Date(Date.now() + config.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
}
