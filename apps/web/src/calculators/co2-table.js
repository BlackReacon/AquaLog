// CO₂-Konzentration aus pH und Karbonathärte.
// Aquaristik-Standard-Formel (JBL-Test, sera): CO₂ [mg/l] = 3 × KH [°dH] × 10^(7 − pH).
// Bei pH 7.0 / KH 5 °dH ergibt das die klassischen ~15 mg/l (optimal).
//
// Der Idealbereich liegt bei 15–35 mg/l für bepflanzte Becken; ab 60 mg/l
// kritisch für Fische, ab 100 mg/l akut toxisch.
export const meta = {
    id: 'co2-table',
    label: 'CO₂ aus pH & KH',
    icon: 'co2',
    description: 'CO₂-Konzentration anhand der gemessenen pH- und KH-Werte. Hilft beim Einstellen der Bio-/Druckgas-Anlage.',
    fields: [
        { key: 'ph', label: 'pH-Wert', type: 'number', min: 4,   max: 10,  step: 0.05, default: 7.0 },
        { key: 'kh', label: 'KH',      unit: '°dH',    type: 'number', min: 0.5, max: 30, step: 0.5,  default: 5 }
    ]
};

export function compute({ ph, kh }) {
    const warnings = [];
    const P = +ph, K = +kh;
    if (!(P > 0 && K > 0)) {
        return { result: null, warnings: ['Bitte pH und KH angeben.'] };
    }

    const co2 = 3 * K * Math.pow(10, 7 - P);

    let zone = 'low';
    if (co2 >= 15 && co2 <= 35) zone = 'optimal';
    else if (co2 > 35 && co2 <= 60) zone = 'high';
    else if (co2 > 60) zone = 'critical';
    else if (co2 < 5) zone = 'verylow';

    if (zone === 'critical') warnings.push('CO₂ über 60 mg/l ist potentiell toxisch für Fische – Belüftung erhöhen.');
    if (zone === 'verylow') warnings.push('Pflanzen werden unter 5 mg/l CO₂ nicht gut wachsen.');
    if (P < 6) warnings.push('Bei pH < 6 wird KH-basierte Berechnung ungenau (Huminsäuren).');
    if (K < 1) warnings.push('Sehr niedrige KH – pH ist instabil, Berechnung mit Vorsicht zu genießen.');

    return {
        result: {
            co2: round(co2, 1),
            zone,
            zoneLabel: ZONE_LABELS[zone]
        },
        warnings
    };
}

const ZONE_LABELS = {
    verylow:  'Sehr niedrig – Pflanzenwachstum gehemmt',
    low:      'Niedrig – ggf. CO₂ erhöhen',
    optimal:  'Optimal für Pflanzen-Aquarium',
    high:     'Hoch – Belüftung im Auge behalten',
    critical: 'Kritisch – Risiko für Fische'
};

export function format(result) {
    if (!result) return null;
    return [
        { label: 'CO₂',      value: result.co2,       unit: 'mg/l', primary: true },
        { label: 'Bereich',  value: result.zoneLabel, primary: false }
    ];
}

function round(n, d = 1) { const p = 10 ** d; return Math.round(n * p) / p; }
