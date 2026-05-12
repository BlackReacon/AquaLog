import { $ } from '../../core/dom.js';
import { todayISO, sortEntries } from '../../core/utils.js';
import { activeTank, saveState } from '../../core/state.js';
import { toast } from '../../ui/toast.js';
import { openModal } from '../../ui/modal.js';
import { renderOnboarding } from '../dashboard/onboarding.js';
import { renderLog } from './log.js';

export function logStock() {
    openModal({
        title: 'Besatz eintragen',
        body: 'Welche Fische wurden hinzugefügt oder entfernt?',
        customHTML: `
            <label for="stockSpeciesInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Fischart (z.B. Neon Tetra, Guppy)</label>
            <input type="text" id="stockSpeciesInput" placeholder="Fischname oder Art" maxlength="50" style="width:100%;margin-bottom:0.6rem;">
            <label for="stockCountInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Anzahl (negativ für Entfernung)</label>
            <input type="number" id="stockCountInput" value="1" style="width:100%;margin-bottom:0.6rem;">
            <label for="stockDateInput" style="display:block;margin-bottom:0.3rem;font-size:0.85rem;">Datum</label>
            <input type="date" id="stockDateInput" value="${todayISO()}" style="width:100%;">
        `,
        confirmText: 'Eintragen',
        onConfirm: () => {
            const species = $('stockSpeciesInput').value.trim();
            const count = parseInt($('stockCountInput').value, 10);
            const date = $('stockDateInput').value || todayISO();
            if (!species) {
                toast('Fischart angeben.', 'error');
                return false;
            }
            if (isNaN(count) || count === 0) {
                toast('Anzahl muss größer oder kleiner als 0 sein.', 'error');
                return false;
            }
            const tank = activeTank();
            tank.entries.unshift({
                id: 'e-' + Date.now(),
                type: 'stock',
                date,
                species,
                count,
                notes: '',
                timestamp: Date.now()
            });
            sortEntries(tank);
            saveState();
            renderOnboarding();
            renderLog();
            const action = count > 0 ? 'hinzugefügt' : 'entfernt';
            toast(`${Math.abs(count)} ${species} ${action}`, 'success');
        }
    });
}
