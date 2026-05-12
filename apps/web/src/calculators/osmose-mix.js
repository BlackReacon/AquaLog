// Mischungs-Verhältnis Osmose-Wasser zu Leitungswasser, um eine
// gewünschte GH/KH zu erreichen. Annahme: Osmose-Wasser hat GH/KH ≈ 0.
//
// Lineare Interpolation: targetGH = (1 - r) × tapGH + r × osmoseGH
// → r = (tapGH − targetGH) / (tapGH − osmoseGH)   mit osmoseGH = 0
//   → r = 1 − (targetGH / tapGH)
export const meta = {
    id: 'osmose-mix',
    label: 'Osmose-Mischung',
    icon: 'water',
    description: 'Wie viel Osmose- und Leitungswasser brauchst du, um deine Ziel-Härte zu erreichen?',
    fields: [
        { key: 'totalL',    label: 'Gesamtmenge',                unit: 'L',   type: 'number', min: 1, max: 10000, step: 1,    default: 30 },
        { key: 'tapGH',     label: 'GH Leitungswasser',          unit: '°dH', type: 'number', min: 0.1, max: 50,  step: 0.5,  default: 16 },
        { key: 'targetGH',  label: 'Ziel-GH',                    unit: '°dH', type: 'number', min: 0,   max: 50,  step: 0.5,  default: 8 },
        { key: 'osmoseGH',  label: 'GH Osmose-Wasser (≈ 0)',     unit: '°dH', type: 'number', min: 0,   max: 5,   step: 0.1,  default: 0 }
    ]
};

export function compute({ totalL, tapGH, targetGH, osmoseGH }) {
    const warnings = [];
    const total = +totalL;
    const tap = +tapGH;
    const target = +targetGH;
    const osmose = +osmoseGH || 0;

    if (!(total > 0 && tap > 0)) {
        return { result: null, warnings: ['Gesamtmenge und Leitungs-GH angeben.'] };
    }
    if (target > tap) {
        return {
            result: null,
            warnings: ['Ziel-GH ist höher als das Leitungswasser – mit Osmose nicht erreichbar. Stattdessen aufhärten (siehe Aufhärtungs-Rechner).']
        };
    }
    if (target < osmose) {
        return {
            result: null,
            warnings: [`Ziel-GH ist unter der Osmose-GH (${osmose} °dH).`]
        };
    }

    // r = Anteil Osmose-Wasser an der Gesamtmenge
    const r = (tap - target) / (tap - osmose);
    const osmoseL = total * r;
    const tapL = total - osmoseL;

    if (r > 0.9) warnings.push('Sehr hoher Osmose-Anteil – aufhärten mit Mineralsalz statt nur Mischen prüfen.');
    if (r < 0.1) warnings.push('Sehr niedriger Osmose-Anteil – ggf. unnötiger Aufwand.');

    return {
        result: {
            osmoseL: round(osmoseL, 2),
            tapL: round(tapL, 2),
            ratioPct: round(r * 100, 0),
            achievedGH: round((1 - r) * tap + r * osmose, 2)
        },
        warnings
    };
}

export function format(result) {
    if (!result) return null;
    return [
        { label: 'Osmose-Anteil',         value: result.osmoseL,    unit: 'L',   primary: true },
        { label: 'Leitungswasser-Anteil', value: result.tapL,       unit: 'L',   primary: true },
        { label: 'Mischungs-Verhältnis',  value: result.ratioPct,   unit: '% Osmose', primary: false },
        { label: 'Erreichte GH',          value: result.achievedGH, unit: '°dH', primary: false }
    ];
}

function round(n, d = 1) { const p = 10 ** d; return Math.round(n * p) / p; }
