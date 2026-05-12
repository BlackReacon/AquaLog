// Besatzdichte-Schätzung. Klassische Faustregel "1 cm Fischlänge pro
// 2 Liter" ist umstritten – wir nutzen sie als grobe Orientierung,
// kombiniert mit Becken-Größen-Mindestgrenze.
//
// In der UI kann der Stocking-Rechner mit der Species-DB verknüpft
// werden, sodass "Fischart auswählen" Endgröße + Schwarmgröße
// vorausfüllt. Hier ist die Basis-Berechnung.
export const meta = {
    id: 'stocking',
    label: 'Besatzdichte',
    icon: 'animal',
    description: 'Wie viele Fische passen in dein Becken? Konservative Schätzung mit Schwarmgrößen-Hinweis.',
    fields: [
        { key: 'volumeL',     label: 'Becken-Netto-Volumen', unit: 'L',  type: 'number', min: 1,  max: 100000, step: 1,   default: 60 },
        { key: 'fishLengthCm', label: 'Endgröße der Fischart', unit: 'cm', type: 'number', min: 0.5, max: 200, step: 0.5, default: 4 },
        { key: 'fishCount',    label: 'Geplante Anzahl',       type: 'number', min: 1,   max: 1000, step: 1, default: 10 },
        { key: 'minSchool',    label: 'Mindest-Schwarmgröße (Schwarmfisch)', type: 'number', min: 1, max: 100, step: 1, default: 6,
          help: 'Z.B. Neon Tetra: 6+. Bei Solitärfisch: 1.' },
        { key: 'minTankL',     label: 'Empfohlenes Mindest-Becken (Art)', unit: 'L', type: 'number', min: 1, max: 10000, step: 1, default: 54,
          help: 'Aus der Fischdatenbank oder Sticker auf dem Aquaristik-Set.' }
    ]
};

export function compute({ volumeL, fishLengthCm, fishCount, minSchool, minTankL }) {
    const warnings = [];
    const issues = [];
    const V = +volumeL, len = +fishLengthCm, count = +fishCount;
    const school = +minSchool || 1;
    const minTank = +minTankL || 0;

    if (!(V > 0 && len > 0 && count > 0)) {
        return { result: null, warnings: ['Volumen, Endgröße und Anzahl angeben.'] };
    }

    // Konservativer Wert: 1 cm pro 2 L für Süßwasser-Kleinfisch < 8 cm
    // Für größere Fische wird die Regel zu großzügig → wir nutzen 1 cm pro 4 L ab 8 cm
    const lPerCm = len < 8 ? 2 : 4;
    const totalCm = len * count;
    const requiredL = totalCm * lPerCm;
    const utilization = requiredL / V;

    let verdict = 'ok';
    let label = 'Im grünen Bereich';
    if (utilization > 1.2)      { verdict = 'overstocked'; label = 'Stark überbesetzt'; }
    else if (utilization > 1.0) { verdict = 'tight';       label = 'Knapp – nur mit guter Filterung'; }
    else if (utilization > 0.8) { verdict = 'high';        label = 'Voll, aber machbar'; }

    if (count < school) {
        issues.push(`Mindest-Schwarmgröße: ${school}. Du planst nur ${count} – Schwarmfische werden gestresst.`);
    }
    if (minTank > 0 && V < minTank) {
        issues.push(`Becken zu klein: Diese Art braucht mindestens ${minTank} L (du hast ${V} L).`);
    }
    if (len > 15 && V < 200) {
        warnings.push('Größere Fische (>15 cm) brauchen meist deutlich mehr als die Faustregel angibt.');
    }
    if (len > 8) {
        warnings.push('Bei Fischen >8 cm wurde die strengere Regel (1 cm pro 4 L) angewendet.');
    }

    return {
        result: {
            totalLengthCm: round(totalCm, 1),
            requiredL: round(requiredL, 1),
            utilizationPct: round(utilization * 100, 0),
            verdict,
            verdictLabel: label,
            issues
        },
        warnings
    };
}

export function format(result) {
    if (!result) return null;
    return [
        { label: 'Gesamt-Fischlänge', value: result.totalLengthCm,   unit: 'cm', primary: false },
        { label: 'Benötigtes Volumen', value: result.requiredL,      unit: 'L',  primary: false },
        { label: 'Auslastung',        value: result.utilizationPct,  unit: '%',  primary: false },
        { label: 'Bewertung',         value: result.verdictLabel,    primary: true }
    ];
}

function round(n, d = 1) { const p = 10 ** d; return Math.round(n * p) / p; }
