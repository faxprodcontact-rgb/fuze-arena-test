// Démarrage du jeu : sauvegarde, gains hors ligne, océan, menus, mise à jour.
import { APP_VERSION } from './version.js?v=20261205195333';
import { newGame, applyOffline, finishLevel } from './engine.js?v=20261205195333';
import './crew.js?v=20261205195333';
import { createSaveStore } from './save.js?v=20261205195333';
import { createSea } from './sea.js?v=20261205195333';
import { createUI, fmt } from './ui.js?v=20261205195333';
import { recordVisit, recordPlayTime, recordLevel, statsSummary } from './stats.js?v=20261205195333';

const store = createSaveStore(window.localStorage);
const fresh = () => newGame(Date.now(), (Math.random() * 2 ** 31) >>> 0);
let state, firstOffline;
try {
  state = store.load() || fresh();
  recordVisit(state, Date.now());      // à lire avant applyOffline, qui remet lastSeen à maintenant
  firstOffline = applyOffline(state, Date.now());
} catch (e) {
  // Sauvegarde impossible à reprendre : on la garde de côté et on repart d'une partie neuve
  try { localStorage.setItem('pirates-save-backup', localStorage.getItem('pirates-save') || ''); } catch (e2) { /* stockage bloqué */ }
  state = fresh();
  firstOffline = { seconds: 0 };
}

function save() {
  state.lastSeen = Date.now();
  store.save(state);
}

const actions = {
  getState: () => state,
  save,
  startLevel(index) { if (sea.startLevel(index)) { ui.render(); } },
  changed() { save(); sea.refresh(); ui.render(); },
};

const sea = createSea(document.getElementById('sea'), () => state, {
  onLevelEnd(result) {
    recordLevel(state, result.index, result.outcome, result.seconds || 0);
    const r = finishLevel(state, result.index, result);
    save();
    sea.refresh();
    ui.showLevelEnd(result, r.credited, r.newPirate, r.firstClear);
    ui.render();
  },
  onGain() { ui.renderResources(); },
});
const ui = createUI(document.getElementById('ui'), () => state, actions, sea);
ui.render();
if (firstOffline.seconds > 60) ui.showAbsence(firstOffline);
save();

// Sauvegardes régulières, et temps de jeu (seulement quand l'écran est visible)
// (pas en arrière-plan : lastSeen doit rester l'heure du départ, pour compter les gains hors ligne)
setInterval(() => { if (document.visibilityState === 'visible') save(); }, 10_000);
setInterval(() => { if (document.visibilityState === 'visible') recordPlayTime(state, 1); }, 1000);

// Écran caché des statistiques de test : 5 appuis en moins de 3 s sur le titre
const taps = [];
ui.titleEl.addEventListener('click', () => {
  const now = Date.now();
  taps.push(now);
  while (taps.length && now - taps[0] > 3000) taps.shift();
  if (taps.length >= 5) { taps.length = 0; ui.showStats(statsHtml()); }
});
function statsHtml() {
  const s = statsSummary(state);
  const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
  const boss = [9, 19, 29].map((i, k) => row(`Boss de la mer ${k + 1}`, s.bossMinutes[i] != null ? `${s.bossMinutes[i]} min` : '—')).join('');
  const visits = s.visitsPerDay.slice(-7).map(v => row(v.day, `${v.count} visite${v.count > 1 ? 's' : ''}`)).join('') || row('Aucune visite', '');
  const hard = s.hardestLevels.map(h => row(`Mer ${Math.floor(h.index / 10) + 1} · Niveau ${h.index % 10 + 1}`, `${h.fails} échec${h.fails > 1 ? 's' : ''} / ${h.tries}`)).join('') || row('Aucun échec', '');
  return `<h2>📊 Stats de test</h2>
    <table>${row('Temps de jeu', `${fmt(Math.round(s.totalMinutes))} min`)}${row('Niveaux réussis', state.progress.cleared)}${boss}</table>
    <h3>Visites par jour</h3><table>${visits}</table>
    <h3>Niveaux les plus durs</h3><table>${hard}</table>
    <p class="small">Ces chiffres restent sur ton téléphone. Rien n'est envoyé sur Internet.</p>`;
}

// Quitter l'appli (appel, écran verrouillé…) : le niveau en cours est abandonné, le butin est gardé
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    sea.abandon();
    save();
  } else {
    recordVisit(state, Date.now());
    const off = applyOffline(state, Date.now());
    save();
    ui.render();
    if (off.seconds > 60) ui.showAbsence(off);
    checkUpdate();
  }
});
window.addEventListener('pagehide', () => { sea.abandon(); save(); });

// Mise à jour : si une nouvelle version est en ligne, on recharge (la partie est sauvegardée avant)
async function checkUpdate() {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const { v } = await r.json();
    if (v && v !== APP_VERSION && !sea.isInLevel()) { save(); location.reload(); }
  } catch (e) { /* hors ligne : on réessaiera */ }
}

// Pour les vérifications automatiques
window.__game = { get state() { return state; }, sea, ui, save, actions };
