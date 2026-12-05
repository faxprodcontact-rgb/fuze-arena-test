// Sauvegarde : le SEUL endroit qui touche au stockage.
// Aujourd'hui sur le téléphone (localStorage) ; plus tard, on branchera Supabase ici.
import { SAVE_VERSION } from './data.js?v=20261205195333';
import { repairState } from './engine.js?v=20261205195333';

const KEY = 'pirates-save';
const BACKUP = 'pirates-save-backup';

export function createSaveStore(storage) {
  return {
    load() {
      const raw = storage.getItem(KEY);
      if (raw == null) return null;
      try {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object' && s.v === SAVE_VERSION) return repairState(s);
      } catch (e) { /* illisible */ }
      storage.setItem(BACKUP, raw);   // on garde l'ancienne partie de côté
      return null;
    },
    save(state) {
      try { storage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* stockage plein ou bloqué */ }
    },
  };
}
