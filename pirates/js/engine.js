// Règles du jeu (sans affichage) : état de partie, bateau, économie, fin de niveau.
import {
  SAVE_VERSION, RESOURCES, PARTS, PART_MATERIAL, PART_FX, PART_COST, SHIPS, BASE_SPEED, BASE_RANGE,
  BASE_MAGNET, LEVEL_POWER, REPLAY_LOOT_MULT, OFFLINE, SEAS, PIRATES, POWERS, MAX_STARS,
} from './data.js?v=20261205195333';

const zeroRes = () => ({ gold: 0, wood: 0, cloth: 0, iron: 0 });
let crewBonusFn = () => ({ hp: 0, damage: 0, speed: 0, lootMult: 0, range: 0 });
let prisonerFn = () => null;
// crew.js se branche ici (évite une dépendance circulaire)
export function setCrewHooks({ crewBonus, freePrisoner }) {
  if (crewBonus) crewBonusFn = crewBonus;
  if (freePrisoner) prisonerFn = freePrisoner;
}

export function newGame(now, seed) {
  return {
    v: SAVE_VERSION, createdAt: now, lastSeen: now, seed: seed >>> 0, rolls: 0,
    res: zeroRes(),
    ship: { model: 0, parts: { hull: 0, cannons: 0, sails: 0, hold: 0 } },
    powers: [SHIPS[0].power],
    crew: { roster: [{ id: 'boulet', stars: 1 }], aboard: ['boulet'] }, // 1 pirate à bord au début
    progress: { cleared: 0 },
    stats: {},
  };
}

// Remet d'aplomb une sauvegarde lue sur le téléphone : champs manquants complétés, nombres abîmés
// remis à 0, pirates ou pouvoirs inconnus retirés. La progression valide est gardée.
export function repairState(raw) {
  const d = newGame(Date.now(), 1);
  const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const int = (x, lo, hi, def = lo) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.floor(x))) : def);
  const num = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
  const s = { ...d, ...obj(raw) };
  s.v = SAVE_VERSION;
  for (const k of ['createdAt', 'lastSeen']) s[k] = Number.isFinite(s[k]) ? s[k] : d[k];
  s.seed = Number.isFinite(s.seed) ? s.seed >>> 0 : d.seed;
  s.rolls = int(s.rolls, 0, 1e9);
  const res = obj(s.res); s.res = {};
  for (const k of RESOURCES) s.res[k] = num(res[k]);
  const ship = obj(s.ship);
  const model = int(ship.model, 0, SHIPS.length - 1);
  const def = SHIPS[model];
  const parts = obj(ship.parts);
  s.ship = { model, parts: {} };
  for (const k of PARTS) s.ship.parts[k] = int(parts[k], 0, def.maxPartLevel);
  const powers = Array.isArray(s.powers) ? s.powers : [];
  s.powers = [];
  for (let i = 0; i < def.powerSlots; i++) {
    const id = powers[i];
    s.powers.push(id && POWERS[id] && !s.powers.includes(id) ? id : null);
  }
  if (s.powers.every(p => p == null)) s.powers[0] = SHIPS[0].power;
  const crew = obj(s.crew);
  const known = new Set(PIRATES.map(p => p.id));
  const seen = new Set();
  s.crew = { ...crew, roster: [], aboard: [] };
  for (const e of Array.isArray(crew.roster) ? crew.roster : []) {
    if (e && known.has(e.id) && !seen.has(e.id)) { seen.add(e.id); s.crew.roster.push({ id: e.id, stars: int(e.stars, 1, MAX_STARS, 1) }); }
  }
  const aboard = Array.isArray(crew.aboard) ? crew.aboard : [];
  for (let i = 0; i < def.crewSlots; i++) {
    const id = aboard[i];
    s.crew.aboard.push(id && seen.has(id) && !s.crew.aboard.includes(id) ? id : null);
  }
  if (crew.recruits != null) s.crew.recruits = int(crew.recruits, 0, 1e6);
  s.progress = { ...obj(s.progress), cleared: int(obj(s.progress).cleared, 0, 1e6) };
  s.stats = obj(s.stats);
  return s;
}

export function shipStats(state) {
  const ship = SHIPS[state.ship.model];
  const p = state.ship.parts;
  const cb = crewBonusFn(state);
  const hp = ship.baseHp * PART_FX.hpGrowth ** p.hull * (1 + cb.hp);
  const damage = ship.baseDmg * PART_FX.dmgGrowth ** p.cannons * (1 + cb.damage);
  const fireRate = ship.fireRate;
  const speed = BASE_SPEED * (1 + PART_FX.speedPerLevel * p.sails) * (1 + cb.speed);
  const holdHours = OFFLINE.baseHours + OFFLINE.hoursPerHoldLevel * p.hold;
  const lootMult = 1 + cb.lootMult;
  const range = BASE_RANGE * (1 + cb.range);
  const magnet = BASE_MAGNET * (1 + cb.range);
  // Puissance : un seul nombre (équilibrage, futur classement)
  const power = Math.round(Math.sqrt(hp * damage * fireRate) * (1 + 0.002 * p.sails) * (1 + 0.001 * p.hold) * 10);
  return { hp, damage, fireRate, speed, holdHours, lootMult, range, magnet, power };
}

export function partCost(state, part) {
  const lvl = state.ship.parts[part];
  if (lvl >= SHIPS[state.ship.model].maxPartLevel) return null;
  const f = PART_COST.growth ** lvl;
  const cost = zeroRes();
  cost.gold = Math.round(PART_COST.gold * f);
  const mat = PART_MATERIAL[part];
  if (mat === 'mix') { cost.wood = cost.cloth = cost.iron = Math.round(PART_COST.mixMaterial * f); }
  else cost[mat] = Math.round(PART_COST.material * f);
  return cost;
}

export function canPay(state, cost) {
  return RESOURCES.every(k => (state.res[k] || 0) >= (cost[k] || 0));
}
function pay(state, cost) { RESOURCES.forEach(k => { state.res[k] -= cost[k] || 0; }); }
export function addRes(state, gains) { RESOURCES.forEach(k => { state.res[k] += gains[k] || 0; }); }

export function upgradePart(state, part) {
  const cost = partCost(state, part);
  if (!cost) return { ok: false, reason: 'max' };
  if (!canPay(state, cost)) return { ok: false, reason: 'resources' };
  pay(state, cost);
  state.ship.parts[part]++;
  return { ok: true };
}

export function canEvolve(state) {
  const next = SHIPS[state.ship.model + 1];
  if (!next) return { ok: false, reason: 'last' };
  const max = SHIPS[state.ship.model].maxPartLevel;
  if (PARTS.some(p => state.ship.parts[p] < max)) return { ok: false, reason: 'parts' };
  if (!canPay(state, next.evolveCost)) return { ok: false, reason: 'resources' };
  return { ok: true };
}

export function evolve(state) {
  const c = canEvolve(state);
  if (!c.ok) return c;
  const next = SHIPS[state.ship.model + 1];
  pay(state, next.evolveCost);
  state.ship.model++;
  while (state.crew.aboard.length < next.crewSlots) state.crew.aboard.push(null);
  while (state.powers.length < next.powerSlots) state.powers.push(null);
  // Le nouveau pouvoir va dans un emplacement libre s'il y en a un
  const free = state.powers.indexOf(null);
  if (free >= 0 && !state.powers.includes(next.power)) state.powers[free] = next.power;
  return { ok: true };
}

export function unlockedPowers(state) {
  return SHIPS.slice(0, state.ship.model + 1).map(s => s.power);
}

export function equipPower(state, slot, powerId) {
  if (slot < 0 || slot >= state.powers.length) return { ok: false, reason: 'slot' };
  if (powerId !== null) {
    if (!unlockedPowers(state).includes(powerId)) return { ok: false, reason: 'locked' };
    if (state.powers.some((p, i) => p === powerId && i !== slot)) return { ok: false, reason: 'duplicate' };
  }
  state.powers[slot] = powerId;
  return { ok: true };
}

export const levelSea = (index) => Math.floor(index / 10);
export const isBossLevel = (index) => index % 10 === 9;
export const recommendedPower = (index) => LEVEL_POWER.base * LEVEL_POWER.growth ** index;

export function finishLevel(state, index, result) {
  const replay = index < state.progress.cleared;
  const mult = replay ? REPLAY_LOOT_MULT : 1;
  const credited = zeroRes();
  RESOURCES.forEach(k => { credited[k] = Math.round((result.loot?.[k] || 0) * mult); });
  addRes(state, credited);
  const firstClear = result.outcome === 'win' && index === state.progress.cleared;
  if (firstClear) state.progress.cleared++;
  const newPirate = result.prisoner ? prisonerFn(state) : null;
  return { credited, firstClear, newPirate };
}

// ---- Mode tranquille et hors ligne (même taux pour les deux) ----
export function idleRate(state) {
  const sea = SEAS[levelSea(Math.min(state.progress.cleared, 29))];
  const st = shipStats(state);
  const f = (1 + PART_FX.idlePerSails * state.ship.parts.sails) * st.lootMult;
  const rate = zeroRes();
  RESOURCES.forEach(k => { rate[k] = sea.idleBase[k] * f; });
  return rate;
}

export function tickIdle(state, dt) {
  const rate = idleRate(state);
  const gains = zeroRes();
  RESOURCES.forEach(k => { gains[k] = rate[k] * dt; });
  addRes(state, gains);
  return gains;
}

export function applyOffline(state, now) {
  const elapsed = (now - state.lastSeen) / 1000;
  const cap = shipStats(state).holdHours * 3600;
  const seconds = Number.isFinite(elapsed) ? Math.min(Math.max(elapsed, 0), cap) : 0;
  const gains = seconds > 0 ? tickIdle(state, seconds) : zeroRes();
  state.lastSeen = now;
  return { seconds, gains };
}
