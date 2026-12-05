// Petites statistiques pour la phase de test. Rien n'est envoyé sur Internet :
// tout reste dans la sauvegarde (state.stats) et se lit sur l'écran caché.
const VISIT_GAP = 10 * 60 * 1000;   // une absence d'au moins 10 min = nouvelle visite
const BOSS_LEVELS = [9, 19, 29];

function st(state) {
  const s = state.stats;
  s.visits ??= {};          // { 'AAAA-MM-JJ': nombre }
  s.playSeconds ??= 0;
  s.levels ??= {};          // { index: { tries, fails } }
  s.bossMinutes ??= {};     // { 9: minutes de jeu à la première victoire }
  return s;
}

function localDay(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function recordVisit(state, now) {
  const s = st(state);
  const last = s.lastVisitAt == null ? null : Math.max(s.lastVisitAt, state.lastSeen || 0);
  if (last != null && now - last < VISIT_GAP) return false;
  const day = localDay(now);
  s.visits[day] = (s.visits[day] || 0) + 1;
  s.lastVisitAt = now;
  return true;
}

export function recordPlayTime(state, seconds) {
  st(state).playSeconds += seconds;
}

export function recordLevel(state, index, outcome, seconds) {
  const s = st(state);
  const L = (s.levels[index] ??= { tries: 0, fails: 0, seconds: 0 });
  L.tries++;
  L.seconds = (L.seconds || 0) + seconds;
  if (outcome === 'lose') L.fails++;
  if (outcome === 'win' && BOSS_LEVELS.includes(index) && s.bossMinutes[index] == null) {
    s.bossMinutes[index] = Math.round(s.playSeconds / 6) / 10;
  }
}

export function statsSummary(state) {
  const s = st(state);
  return {
    totalMinutes: Math.round(s.playSeconds / 6) / 10,
    visitsPerDay: Object.keys(s.visits).sort().map(day => ({ day, count: s.visits[day] })),
    bossMinutes: { ...s.bossMinutes },
    hardestLevels: Object.entries(s.levels)
      .map(([i, L]) => ({ index: +i, fails: L.fails, tries: L.tries }))
      .filter(x => x.fails > 0)
      .sort((a, b) => b.fails - a.fails || a.index - b.index)
      .slice(0, 5),
  };
}
