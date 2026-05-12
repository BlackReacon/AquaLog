// Image-Pipeline:
//  - Original wird zu WebP Q90 konvertiert (verlustarm, 50–70 % kleiner)
//  - Display max 1280 px Längskante (für Galerie-Detail)
//  - Thumb max 320 px Längskante (für Gallery-Cards)
//
// Speicher-Layout: <PHOTOS_DIR>/<userId>/<photoId>/{original,display,thumb}.webp
// Photo-ID kennen wir vor dem DB-Insert nicht → wir generieren eine
// kollisions­arme UUID-ähnliche Subfolder-ID und verlinken sie in
// der DB als Pfad-Komponente.
import sharp from 'sharp';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { config } from '../config.js';

const DISPLAY_MAX = 1280;
const THUMB_MAX = 320;
const QUALITY_DISPLAY = 86;
const QUALITY_ORIG = 90;
const QUALITY_THUMB = 80;

export function newAssetId() {
    return randomBytes(12).toString('hex');
}

export async function processAndStore({ buffer, userId, assetId }) {
    const dir = join(config.PHOTOS_DIR, String(userId), assetId);
    await mkdir(dir, { recursive: true });

    // Sharp einmal mit metadata() öffnen – auto-rotate wenn EXIF-Orientierung
    const base = sharp(buffer, { failOn: 'truncated' }).rotate();
    const meta = await base.metadata();

    // Original als WebP Q90 (kein Re-Encoding-Loss, aber ohne EXIF-PII)
    const originalBuf = await base
        .clone()
        .webp({ quality: QUALITY_ORIG, effort: 4 })
        .toBuffer();

    const displayBuf = await base
        .clone()
        .resize({
            width: DISPLAY_MAX,
            height: DISPLAY_MAX,
            fit: 'inside',
            withoutEnlargement: true
        })
        .webp({ quality: QUALITY_DISPLAY })
        .toBuffer();

    const thumbBuf = await base
        .clone()
        .resize({
            width: THUMB_MAX,
            height: THUMB_MAX,
            fit: 'cover',     // Quadratische Galerie-Cards
            position: 'attention'
        })
        .webp({ quality: QUALITY_THUMB })
        .toBuffer();

    await writeFile(join(dir, 'original.webp'), originalBuf);
    await writeFile(join(dir, 'display.webp'), displayBuf);
    await writeFile(join(dir, 'thumb.webp'), thumbBuf);

    // Pfade relativ zum PHOTOS_DIR-Root für die DB
    const rel = (file) => join(String(userId), assetId, file);

    return {
        original_path: rel('original.webp'),
        display_path: rel('display.webp'),
        thumb_path: rel('thumb.webp'),
        mime: 'image/webp',
        original_bytes: originalBuf.length,
        width: meta.width || null,
        height: meta.height || null
    };
}

export async function deleteAsset({ userId, assetId }) {
    const dir = join(config.PHOTOS_DIR, String(userId), assetId);
    await rm(dir, { recursive: true, force: true });
}

export function absolutePath(relativePath) {
    return join(config.PHOTOS_DIR, relativePath);
}
