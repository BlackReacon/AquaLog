// Aufhärtungs-Rechner: aus weichem (oder Osmose-)Wasser auf gewünschte
// GH und KH bringen.
//
// Standardwerte (1 g/100 L pro 1 °dH):
//   Calciumchlorid-Dihydrat (CaCl₂·2H₂O):  3.97 g/100 L pro 1 °dH (GH)
//   Magnesiumsulfat (MgSO₄·7H₂O, Bittersalz): 4.43 g/100 L pro 1 °dH (GH)
//   Natriumhydrogencarbonat (NaHCO₃, Speisesoda): 2.99 g/100 L pro 1 °dH (KH)
//
// Ca:Mg-Verhältnis empfohlen: 3:1 bis 4:1 (Mol-Verhältnis ähnlich Massen-
// Verhältnis ~3:1).
export const meta = {
    id: 'hardness',
    label: 'Aufhärtung',
    icon: 'water',
    description: 'Wie viel CaCl₂, MgSO₄ und NaHCO₃ brauchst du, um GH und KH gezielt zu erhöhen?',
    fields: [
        { key: 'volumeL',  label: 'Wassermenge',         unit: 'L',   type: 'number', min: 1,  max: 10000, step: 1,    default: 100 },
        { key: 'currentGH', label: 'Aktuelle GH',        unit: '°dH', type: 'number', min: 0,  max: 50,    step: 0.5,  default: 0 },
        { key: 'targetGH',  label: 'Ziel-GH',            unit: '°dH', type: 'number', min: 0,  max: 50,    step: 0.5,  default: 8 },
        { key: 'currentKH', label: 'Aktuelle KH',        unit: '°dH', type: 'number', min: 0,  max: 30,    step: 0.5,  default: 0 },
        { key: 'targetKH',  label: 'Ziel-KH',            unit: '°dH', type: 'number', min: 0,  max: 30,    step: 0.5,  default: 4 },
        { key: 'caMgRatio', label: 'Ca:Mg-Verhältnis',   type: 'select', default: '3to1',
          options: [
              { value: '3to1', label: '3 : 1 (Standard)' },
              { value: '4to1', label: '4 : 1 (eher Cichliden)' },
              { value: 'caonly', label: 'Nur Calcium' }
          ] }
    ]
};

const CACL2_PER_DH_PER_100L = 3.97;   // g pro 1 °dH GH pro 100 L
const MGSO4_PER_DH_PER_100L = 4.43;
const NAHCO3_PER_DH_PER_100L = 2.99;

const RATIO_FACTORS = {
    '3to1':  { ca: 0.75, mg: 0.25 },
    '4to1':  { ca: 0.80, mg: 0.20 },
    'caonly': { ca: 1.0,  mg: 0.0  }
};

export function compute({ volumeL, currentGH, targetGH, currentKH, targetKH, caMgRatio }) {
    const warnings = [];
    const V = +volumeL;
    const dGH = Math.max(0, (+targetGH || 0) - (+currentGH || 0));
    const dKH = Math.max(0, (+targetKH || 0) - (+currentKH || 0));

    if (!(V > 0)) return { result: null, warnings: ['Wassermenge angeben.'] };

    const ratio = RATIO_FACTORS[caMgRatio] || RATIO_FACTORS['3to1'];
    const dGH_Ca = dGH * ratio.ca;
    const dGH_Mg = dGH * ratio.mg;

    const cacl2_g  = (CACL2_PER_DH_PER_100L  * dGH_Ca / 100) * V;
    const mgso4_g  = (MGSO4_PER_DH_PER_100L  * dGH_Mg / 100) * V;
    const nahco3_g = (NAHCO3_PER_DH_PER_100L * dKH    / 100) * V;

    if ((+targetGH || 0) < (+currentGH || 0)) {
        warnings.push('Ziel-GH ist niedriger als aktuell – Aufhärtung kann nicht reduzieren. Osmose-Mix nutzen.');
    }
    if ((+targetKH || 0) < (+currentKH || 0)) {
        warnings.push('Ziel-KH ist niedriger als aktuell – ebenfalls nur über Osmose.');
    }
    if ((+targetGH || 0) > 0 && (+targetGH || 0) < (+targetKH || 0)) {
        warnings.push('Ungewöhnlich: KH > GH. Prüfe deine Eingaben.');
    }

    return {
        result: {
            cacl2_g:  round(cacl2_g, 2),
            mgso4_g:  round(mgso4_g, 2),
            nahco3_g: round(nahco3_g, 2),
            deltaGH:  round(dGH, 1),
            deltaKH:  round(dKH, 1)
        },
        warnings
    };
}

export function format(result) {
    if (!result) return null;
    return [
        { label: 'Calciumchlorid (CaCl₂·2H₂O)',     value: result.cacl2_g,  unit: 'g',   primary: true },
        { label: 'Magnesiumsulfat (Bittersalz)',     value: result.mgso4_g,  unit: 'g',   primary: true },
        { label: 'Natron (NaHCO₃, KH-Erhöher)',      value: result.nahco3_g, unit: 'g',   primary: true },
        { label: 'GH-Anhebung',                       value: result.deltaGH,  unit: '°dH', primary: false },
        { label: 'KH-Anhebung',                       value: result.deltaKH,  unit: '°dH', primary: false }
    ];
}

function round(n, d = 1) { const p = 10 ** d; return Math.round(n * p) / p; }
