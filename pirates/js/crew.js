// Équipage : taverne, doublons (étoiles), places à bord, prisonniers, bonus.
import { RARITIES, JOBS, PIRATES, TAVERN, MAX_STARS, STAR_BONUS } from './data.js?v=20261205192830';
import { makeRng } from './rng.js?v=20261205192830';
import { canPay, setCrewHooks } from './engine.js?v=20261205192830';

export const pirateDef = (id) => PIRATES.find(p => p.id === id);
export const rarityDef = (id) => RARITIES.find(r => r.id === id);

// Un tirage aléatoire reproductible, qui avance à chaque utilisation
export function nextRng(state) {
  state.rolls = (state.rolls || 0) + 1;
  return makeRng((state.seed ^ Math.imul(state.rolls, 2654435761)) >>> 0);
}

function pickRarity(rng, allowed) {
  const list = RARITIES.filter(r => !allowed || allowed.includes(r.id));
  let x = rng() * list.reduce((a, r) => a + r.weight, 0);
  for (const r of list) { if ((x -= r.weight) < 0) return r.id; }
  return list[list.length - 1].id;
}

function addPirate(state, def, paid) {
  const entry = state.crew.roster.find(e => e.id === def.id);
  if (!entry) { state.crew.roster.push({ id: def.id, stars: 1 }); return { duplicate: false, refund: 0 }; }
  if (entry.stars < MAX_STARS) { entry.stars++; return { duplicate: true, refund: 0 }; }
  const refund = Math.floor(paid / 2);
  state.res.gold += refund;
  return { duplicate: true, refund };
}

function draw(rng, allowed) {
  const rarity = pickRarity(rng, allowed);
  const pool = PIRATES.filter(p => p.rarity === rarity);
  return pool[Math.floor(rng() * pool.length)];
}

export function tavernCost(state) {
  return { gold: Math.round(TAVERN.baseGold * TAVERN.growth ** (state.crew.recruits || 0)) };
}

export function recruit(state, rng) {
  const cost = tavernCost(state);
  if (!canPay(state, cost)) return { ok: false, reason: 'resources' };
  state.res.gold -= cost.gold;
  state.crew.recruits = (state.crew.recruits || 0) + 1;
  const pirate = draw(rng);
  return { ok: true, pirate, ...addPirate(state, pirate, cost.gold) };
}

export function freePrisoner(state, rng) {
  const pirate = draw(rng, ['common', 'rare']);
  addPirate(state, pirate, TAVERN.baseGold);
  return pirate;
}

export function assignCrew(state, slot, pirateId) {
  const aboard = state.crew.aboard;
  if (slot < 0 || slot >= aboard.length) return { ok: false, reason: 'slot' };
  if (pirateId !== null) {
    if (!state.crew.roster.some(e => e.id === pirateId)) return { ok: false, reason: 'unknown' };
    if (aboard.some((id, i) => id === pirateId && i !== slot)) return { ok: false, reason: 'aboard' };
  }
  aboard[slot] = pirateId;
  return { ok: true };
}

export function pirateBonus(entry) {
  const def = pirateDef(entry.id);
  return rarityDef(def.rarity).bonus * (1 + STAR_BONUS * (entry.stars - 1));
}

export function crewBonus(state) {
  const b = { hp: 0, damage: 0, speed: 0, lootMult: 0, range: 0 };
  for (const id of state.crew.aboard) {
    if (!id) continue;
    const entry = state.crew.roster.find(e => e.id === id);
    if (!entry) continue;
    b[JOBS[pirateDef(id).job].stat] += pirateBonus(entry);
  }
  return b;
}

setCrewHooks({ crewBonus, freePrisoner: (state) => freePrisoner(state, nextRng(state)) });
