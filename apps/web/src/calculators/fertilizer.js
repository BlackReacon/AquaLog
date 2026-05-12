// NPK-Dünger-Mengen für bepflanzte Becken. Berechnet, wie viel
// Nährsalz nötig ist um eine Ziel-Konzentration zu erreichen.
//
// Häufige Salze:
//   KNO3  → 13.85 % N (NO3 enthält 22.6 % N), 38.6 % K
//   KH2PO4 → 22.7 % P, 28.7 % K
//   K2SO4 → 44.9 % K
//   MgSO4·7H2O → 9.86 % Mg
//
// Vereinfachte Formel: ZielKonzentration [mg/l] × Volumen [L] / Salz-%
// = Salzmenge in mg.
export const meta = {
    id: 'fertilizer',
    label: 'NPK-Dünger',
    icon: 'leaf',
    description: 'Mengen an KNO₃, KH₂PO₄ und K₂SO₄ für deine Wunsch-Konzentrationen (Estimative Index oder PPS-Pro).',
    fields: [
        { key: 'volumeL',     label: 'Wasservolumen',            unit: 'L',    type: 'number', min: 1, max: 100000, step: 1,    default: 60 },
        { key: 'targetNO3',   label: 'Ziel NO₃',                 unit: 'mg/l', type: 'number', min: 0, max: 50,     step: 0.5,  default: 10 },
        { key: 'targetPO4',   label: 'Ziel PO₄',                 unit: 'mg/l', type: 'number', min: 0, max: 5,      step: 0.05, default: 1 },
        { key: 'targetK',     label: 'Ziel K (zusätzlich, K₂SO₄)', unit: 'mg/l', type: 'number', min: 0, max: 50,    step: 0.5,  default: 5 }
    ]
};

// Anteile elementar bzw. als Salz-zu-Ion-Konversion
const KNO3_NO3_FRACTION = 0.6133;   // 1 g KNO3 → 0.6133 g NO3
const KNO3_K_FRACTION   = 0.3866;   // 1 g KNO3 → 0.3866 g K
const KH2PO4_PO4_FRACTION = 0.6981; // 1 g KH2PO4 → 0.6981 g PO4
const KH2PO4_K_FRACTION   = 0.2872;
const K2SO4_K_FRACTION   = 0.4487;

export function compute({ volumeL, targetNO3, targetPO4, targetK }) {
    const warnings = [];
    const V = +volumeL;
    const no3 = +targetNO3 || 0;
    const po4 = +targetPO4 || 0;
    const k   = +targetK   || 0;

    if (!(V > 0)) return { result: null, warnings: ['Volumen angeben.'] };

    // Mengen in mg, dann mg → g umrechnen
    const kno3Mg = no3 * V / KNO3_NO3_FRACTION;
    const kh2po4Mg = po4 * V / KH2PO4_PO4_FRACTION;

    // Beigemengter Kalium aus KNO3 + KH2PO4
    const kFromKNO3 = kno3Mg * KNO3_K_FRACTION;
    const kFromKH2PO4 = kh2po4Mg * KH2PO4_K_FRACTION;
    const kAlready = (kFromKNO3 + kFromKH2PO4) / V; // mg/l
    const kRemaining = Math.max(0, k - kAlready);
    const k2so4Mg = kRemaining * V / K2SO4_K_FRACTION;

    if (no3 > 25) warnings.push('NO₃ über 25 mg/l überlastet meist die Filtration.');
    if (po4 > 2) warnings.push('PO₄ über 2 mg/l fördert Algen, falls NO₃ nicht entsprechend mitsteigt.');
    if (kAlready >= k && k > 0) warnings.push('Kalium-Bedarf bereits durch KNO₃ + KH₂PO₄ gedeckt – kein K₂SO₄ nötig.');

    return {
        result: {
            kno3G:    round(kno3Mg / 1000, 3),
            kh2po4G:  round(kh2po4Mg / 1000, 3),
            k2so4G:   round(k2so4Mg / 1000, 3),
            kFromOthersMgL: round(kAlready, 1)
        },
        warnings
    };
}

export function format(result) {
    if (!result) return null;
    return [
        { label: 'KNO₃ (NO₃ + K)',  value: result.kno3G,   unit: 'g',  primary: true },
        { label: 'KH₂PO₄ (PO₄ + K)', value: result.kh2po4G, unit: 'g',  primary: true },
        { label: 'K₂SO₄ (zusätzliches K)', value: result.k2so4G, unit: 'g', primary: true },
        { label: 'K aus KNO₃/KH₂PO₄', value: result.kFromOthersMgL, unit: 'mg/l', primary: false }
    ];
}

function round(n, d = 1) { const p = 10 ** d; return Math.round(n * p) / p; }
