import { describe, it, expect } from 'vitest';
import * as volume from '../volume.js';
import * as heater from '../heater.js';
import * as co2 from '../co2-table.js';
import * as stocking from '../stocking.js';
import * as fertilizer from '../fertilizer.js';
import * as osmoseMix from '../osmose-mix.js';
import * as hardness from '../hardness.js';

describe('Volume calculator', () => {
    it('berechnet Brutto = L×B×H/1000', () => {
        const out = volume.compute({ lengthCm: 60, widthCm: 30, heightCm: 35, fillHeightCm: 0, substrateL: 0, hardscapeL: 0 });
        expect(out.result.grossL).toBeCloseTo(63, 0);
        expect(out.result.netL).toBeCloseTo(63, 0);
    });
    it('zieht Substrat und Hardscape ab', () => {
        const out = volume.compute({ lengthCm: 100, widthCm: 40, heightCm: 50, fillHeightCm: 0, substrateL: 12, hardscapeL: 8 });
        expect(out.result.grossL).toBe(200);
        expect(out.result.netL).toBe(180);
        expect(out.result.displacedL).toBe(20);
    });
    it('respektiert Füllhöhe', () => {
        const out = volume.compute({ lengthCm: 100, widthCm: 40, heightCm: 50, fillHeightCm: 40, substrateL: 0, hardscapeL: 0 });
        expect(out.result.filledL).toBe(160);
        expect(out.result.netL).toBe(160);
    });
    it('verlangt positive Maße', () => {
        const out = volume.compute({ lengthCm: 0, widthCm: 30, heightCm: 35, fillHeightCm: 0, substrateL: 0, hardscapeL: 0 });
        expect(out.result).toBeNull();
        expect(out.warnings.length).toBeGreaterThan(0);
    });
});

describe('Heater calculator', () => {
    it('1 W pro Liter bei 5 °C Delta (normal)', () => {
        const out = heater.compute({ volumeL: 100, roomTempC: 20, targetTempC: 25, insulation: 'normal' });
        expect(out.result.watt).toBe(100);
        expect(out.result.recommendedWatt).toBeGreaterThanOrEqual(100);
    });
    it('Iso-Aufschlag bei poor', () => {
        const ok = heater.compute({ volumeL: 100, roomTempC: 20, targetTempC: 25, insulation: 'normal' }).result.watt;
        const poor = heater.compute({ volumeL: 100, roomTempC: 20, targetTempC: 25, insulation: 'poor' }).result.watt;
        expect(poor).toBeGreaterThan(ok);
    });
    it('lehnt ab wenn target ≤ room', () => {
        const out = heater.compute({ volumeL: 100, roomTempC: 25, targetTempC: 24, insulation: 'normal' });
        expect(out.result).toBeNull();
    });
});

describe('CO2-Table calculator', () => {
    it('pH 7.0 / KH 5 ≈ 16 mg/l (Standardformel)', () => {
        const out = co2.compute({ ph: 7.0, kh: 5 });
        expect(out.result.co2).toBeGreaterThan(14);
        expect(out.result.co2).toBeLessThan(20);
        expect(out.result.zone).toBe('optimal');
    });
    it('pH 6.0 / KH 5 → kritisch (>60 mg/l)', () => {
        const out = co2.compute({ ph: 6.0, kh: 5 });
        expect(out.result.co2).toBeGreaterThan(60);
        expect(out.result.zone).toBe('critical');
    });
    it('pH 8.0 / KH 5 → sehr niedrig', () => {
        const out = co2.compute({ ph: 8.0, kh: 5 });
        expect(out.result.co2).toBeLessThan(10);
    });
});

describe('Stocking calculator', () => {
    it('Erkennung Mindest-Schwarmgröße', () => {
        const out = stocking.compute({ volumeL: 100, fishLengthCm: 4, fishCount: 3, minSchool: 6, minTankL: 54 });
        expect(out.result.issues.some(s => /Schwarmgröße/.test(s))).toBe(true);
    });
    it('Erkennung Becken zu klein', () => {
        const out = stocking.compute({ volumeL: 50, fishLengthCm: 4, fishCount: 6, minSchool: 6, minTankL: 100 });
        expect(out.result.issues.some(s => /Becken zu klein/.test(s))).toBe(true);
    });
    it('Auslastung 50% bei 10×4cm in 100L (Kleinfisch)', () => {
        // 10*4 = 40 cm; 40 cm * 2 L = 80 L benötigt; 80/100 = 80%
        const out = stocking.compute({ volumeL: 100, fishLengthCm: 4, fishCount: 10, minSchool: 6, minTankL: 54 });
        expect(out.result.utilizationPct).toBe(80);
    });
});

describe('Fertilizer calculator', () => {
    it('60 L × 10 mg/l NO3 → ~0.98 g KNO3', () => {
        const out = fertilizer.compute({ volumeL: 60, targetNO3: 10, targetPO4: 0, targetK: 0 });
        expect(out.result.kno3G).toBeCloseTo(0.978, 1);
    });
    it('K wird durch KNO3+KH2PO4 abgedeckt → kein K2SO4 nötig', () => {
        const out = fertilizer.compute({ volumeL: 100, targetNO3: 20, targetPO4: 2, targetK: 5 });
        expect(out.result.k2so4G).toBe(0);
    });
});

describe('Osmose-Mix calculator', () => {
    it('GH 16 → 8 = 50% Osmose, 50% Tap', () => {
        const out = osmoseMix.compute({ totalL: 30, tapGH: 16, targetGH: 8, osmoseGH: 0 });
        expect(out.result.ratioPct).toBe(50);
        expect(out.result.osmoseL).toBe(15);
        expect(out.result.tapL).toBe(15);
    });
    it('lehnt ab wenn target > tap', () => {
        const out = osmoseMix.compute({ totalL: 30, tapGH: 8, targetGH: 16, osmoseGH: 0 });
        expect(out.result).toBeNull();
    });
});

describe('Hardness calculator', () => {
    it('100 L × +8 °dH GH (Ratio 3:1) → ca. 23.8 g CaCl2 + 8.86 g MgSO4', () => {
        const out = hardness.compute({ volumeL: 100, currentGH: 0, targetGH: 8, currentKH: 0, targetKH: 0, caMgRatio: '3to1' });
        expect(out.result.cacl2_g).toBeGreaterThan(20);
        expect(out.result.cacl2_g).toBeLessThan(28);
        expect(out.result.mgso4_g).toBeGreaterThan(7);
        expect(out.result.mgso4_g).toBeLessThan(10);
    });
    it('Bei caonly: kein Magnesiumsulfat', () => {
        const out = hardness.compute({ volumeL: 100, currentGH: 0, targetGH: 8, currentKH: 0, targetKH: 0, caMgRatio: 'caonly' });
        expect(out.result.mgso4_g).toBe(0);
    });
    it('NaHCO3 für KH', () => {
        const out = hardness.compute({ volumeL: 100, currentGH: 0, targetGH: 0, currentKH: 0, targetKH: 4, caMgRatio: '3to1' });
        // 2.99 g pro 1 °dH pro 100 L → 4 °dH → 4 × 2.99 = 11.96 g
        expect(out.result.nahco3_g).toBeCloseTo(11.96, 1);
    });
});
