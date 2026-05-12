// Zentrales Register aller Calculator-Module. Jedes Modul exportiert
// `meta` (Felder + Beschreibung) und `compute(input)`. Optional `format`
// für strukturierte Result-Cards.
import * as volume     from './volume.js';
import * as heater     from './heater.js';
import * as co2Table   from './co2-table.js';
import * as stocking   from './stocking.js';
import * as fertilizer from './fertilizer.js';
import * as osmoseMix  from './osmose-mix.js';
import * as hardness   from './hardness.js';

export const CALCULATORS = [
    volume, heater, co2Table, stocking, fertilizer, osmoseMix, hardness
];

export function findCalculator(id) {
    return CALCULATORS.find(c => c.meta.id === id);
}
