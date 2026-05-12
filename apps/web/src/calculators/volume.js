// Becken-Volumen aus L×B×H, abzüglich Substrat und Hardscape (Steine,
// Wurzeln, Deko). Dünnglas-Verdrängung wird vereinfacht ignoriert –
// für unsere Genauigkeitsanforderungen (±5 %) ausreichend.
export const meta = {
    id: 'volume',
    label: 'Volumen-Kalkulator',
    icon: 'ruler',
    description: 'Brutto- und Netto-Volumen aus den Außenmaßen plus Substrat- und Hardscape-Verdrängung.',
    fields: [
        { key: 'lengthCm',    label: 'Länge',     unit: 'cm', type: 'number', min: 1,    max: 1000, step: 0.5, default: 60 },
        { key: 'widthCm',     label: 'Breite',    unit: 'cm', type: 'number', min: 1,    max: 1000, step: 0.5, default: 30 },
        { key: 'heightCm',    label: 'Höhe',      unit: 'cm', type: 'number', min: 1,    max: 1000, step: 0.5, default: 35 },
        { key: 'fillHeightCm', label: 'Füllhöhe (optional)', unit: 'cm', type: 'number', min: 1, max: 1000, step: 0.5, default: 0,
          help: 'Lass leer / 0 für „bis zum Rand"' },
        { key: 'substrateL',  label: 'Substrat',  unit: 'L', type: 'number', min: 0,    max: 10000, step: 0.5, default: 0 },
        { key: 'hardscapeL',  label: 'Hardscape', unit: 'L', type: 'number', min: 0,    max: 10000, step: 0.5, default: 0,
          help: 'Steine, Wurzeln, große Dekoration. Schätzung: 1 kg ≈ 0,4 L für Stein.' }
    ]
};

export function compute({ lengthCm, widthCm, heightCm, fillHeightCm, substrateL, hardscapeL }) {
    const warnings = [];
    const L = +lengthCm, W = +widthCm, H = +heightCm;
    if (!(L > 0 && W > 0 && H > 0)) {
        return { result: null, warnings: ['Bitte Länge, Breite und Höhe angeben.'] };
    }

    const grossL = (L * W * H) / 1000;
    const usedHeight = +fillHeightCm > 0 && +fillHeightCm <= H ? +fillHeightCm : H;
    const filledL = (L * W * usedHeight) / 1000;
    const sub = +substrateL || 0;
    const hard = +hardscapeL || 0;
    const netL = Math.max(0, filledL - sub - hard);

    if (netL < grossL * 0.4) {
        warnings.push('Auffällig viel Verdrängung – prüfe Substrat-/Hardscape-Werte.');
    }

    return {
        result: {
            grossL: round(grossL, 1),
            filledL: round(filledL, 1),
            netL: round(netL, 1),
            displacedL: round(sub + hard, 1)
        },
        warnings
    };
}

export function format(result) {
    if (!result) return null;
    return [
        { label: 'Brutto (gesamt)',   value: result.grossL,   unit: 'L', primary: false },
        { label: 'Bei Füllhöhe',      value: result.filledL,  unit: 'L', primary: false },
        { label: 'Netto (Wasser)',    value: result.netL,     unit: 'L', primary: true },
        { label: 'Verdrängung',       value: result.displacedL, unit: 'L', primary: false }
    ];
}

function round(n, d = 1) {
    const p = 10 ** d;
    return Math.round(n * p) / p;
}
