// Heizer-Wattage anhand Volumen und Temperaturdifferenz Raum→Becken.
// Faustformel laut DATZ: ca. 1 W pro Liter bei 5 °C Differenz, plus
// Aufschlag für schlecht isolierte Becken / kühle Räume.
export const meta = {
    id: 'heater',
    label: 'Heizer-Watt',
    icon: 'temperature',
    description: 'Empfohlene Heizer-Leistung für dein Becken anhand Raum- und Zieltemperatur.',
    fields: [
        { key: 'volumeL',    label: 'Becken-Netto-Volumen', unit: 'L',  type: 'number', min: 1,  max: 100000, step: 1, default: 60 },
        { key: 'roomTempC',  label: 'Raumtemperatur (Winter, kältester Monat)', unit: '°C', type: 'number', min: -20, max: 40, step: 0.5, default: 19 },
        { key: 'targetTempC', label: 'Zieltemperatur Becken', unit: '°C', type: 'number', min: 18, max: 32, step: 0.5, default: 25 },
        { key: 'insulation', label: 'Isolierung', type: 'select', default: 'normal',
          options: [
              { value: 'good',   label: 'Gut (Rückwand isoliert, Cabinet)' },
              { value: 'normal', label: 'Normal (Standard-Rahmenbecken)' },
              { value: 'poor',   label: 'Schwach (offen, Kellerraum)' }
          ]
        }
    ]
};

const INSULATION_FACTOR = { good: 0.85, normal: 1.0, poor: 1.2 };

export function compute({ volumeL, roomTempC, targetTempC, insulation }) {
    const warnings = [];
    const V = +volumeL, room = +roomTempC, target = +targetTempC;
    if (!(V > 0)) return { result: null, warnings: ['Volumen angeben.'] };
    if (!(target > room)) {
        return {
            result: null,
            warnings: ['Zieltemperatur muss größer als Raumtemperatur sein – sonst ist kein Heizer nötig.']
        };
    }

    const delta = target - room;
    const factor = INSULATION_FACTOR[insulation] ?? 1.0;
    // 1 W pro Liter pro 5 °C Delta + Iso-Aufschlag
    const watt = Math.round(V * (delta / 5) * factor);

    // Auf gängige Heizer-Größen aufrunden
    const STANDARDS = [25, 50, 75, 100, 150, 200, 250, 300];
    const recommended = STANDARDS.find(s => s >= watt) ?? Math.ceil(watt / 50) * 50;

    if (watt > 300) warnings.push('Sehr großes Becken – 2 Heizer parallel sicherer als ein einzelner.');
    if (target - room < 3) warnings.push('Geringer Heizbedarf – ggf. reicht ein 25-W-Mini-Heizer.');

    return {
        result: {
            watt,
            recommendedWatt: recommended,
            deltaC: round(delta, 1)
        },
        warnings
    };
}

export function format(result) {
    if (!result) return null;
    return [
        { label: 'Berechnet',         value: result.watt,            unit: 'W',  primary: false },
        { label: 'Empfohlene Größe',  value: result.recommendedWatt, unit: 'W',  primary: true },
        { label: 'Temperaturdifferenz', value: result.deltaC,        unit: '°C', primary: false }
    ];
}

function round(n, d = 1) { const p = 10 ** d; return Math.round(n * p) / p; }
