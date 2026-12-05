// Niveaux : génération et simulation pas à pas (sans affichage).
// Le monde fait 360 de large ; le bateau du joueur est à 75 % de la hauteur et les ennemis descendent.
import { SEAS, ENEMIES, POWERS, PRISONER, LEVEL_LOOT, LEVEL_SCALE, LEVEL_SPAWN, BASE_SPEED, BASE_RANGE, BASE_MAGNET } from './data.js?v=20261205195333';
import { makeRng } from './rng.js?v=20261205195333';
import { levelSea, isBossLevel, recommendedPower } from './engine.js?v=20261205195333';

const W = 360, STEP = 1 / 60, PLAYER_R = 23;
const MATS = ['wood', 'cloth', 'iron'];
const CRATE_KINDS = ['gold', 'wood', 'cloth', 'iron'];

// Stats d'un bateau « de référence » d'une puissance donnée (tests, équilibrage, force des niveaux)
export function refStats(power) {
  const dps = power / (10 * Math.sqrt(LEVEL_SCALE.hpDpsRatio));
  const fireRate = LEVEL_SCALE.refFireRate;
  return { hp: LEVEL_SCALE.hpDpsRatio * dps, damage: dps / fireRate, fireRate, speed: BASE_SPEED,
    range: BASE_RANGE, magnet: BASE_MAGNET, lootMult: 1, holdHours: 8, power };
}

const lootUnit = (index) => LEVEL_LOOT.growth ** index;

export function levelConfig(index, seed) {
  const rng = makeRng((seed * 1009 + index * 7919 + 1) >>> 0);
  const sea = levelSea(index), boss = isBossLevel(index), n = index % 10;
  const types = SEAS[sea].enemies;
  const pick = () => (rng() < 0.6 ? types[0] : types[1]);
  const xr = () => Math.round(30 + rng() * 300);
  const spawns = [];
  let t = 2;
  if (boss) {
    for (let i = 0; i < LEVEL_SPAWN.bossMinions; i++) { spawns.push({ t, type: pick(), x: xr() }); t += LEVEL_SPAWN.bossMinionGap; }
    spawns.push({ t: t + 3, type: SEAS[sea].boss, x: 180 });
  } else {
    const count = LEVEL_SPAWN.baseCount + LEVEL_SPAWN.perLevel * n;
    for (let i = 0; i < count; i++) {
      spawns.push({ t: Math.round(t * 10) / 10, type: pick(), x: xr() });
      if (rng() < LEVEL_SPAWN.pairChance && i < count - 1) { i++; spawns.push({ t: Math.round(t * 10) / 10, type: pick(), x: xr() }); }
      t += LEVEL_SPAWN.intervalMin + rng() * LEVEL_SPAWN.intervalRand;
    }
  }
  const crates = [];
  const nc = LEVEL_SPAWN.crateBase + Math.floor(n / 3);
  const last = spawns[spawns.length - 1].t;
  for (let i = 0; i < nc; i++) {
    crates.push({ t: Math.round((3 + rng() * Math.max(1, last - 3)) * 10) / 10, x: xr(), kind: CRATE_KINDS[Math.floor(rng() * 4)] });
  }
  crates.sort((a, b) => a.t - b.t);
  return { index, sea, boss, seed, spawns, crates };
}

export function createLevel(config, stats, powers, opts = {}) {
  const H = opts.height || 640;
  const idle = !!opts.idle;
  const index = config ? config.index : 0;
  const ref = refStats(config ? recommendedPower(index) : stats.power || 1);
  const dpsRef = ref.damage * ref.fireRate;
  const playerDps = stats.damage * stats.fireRate;
  return {
    config, idle, H, W, stats, powers: powers.slice(), index,
    seaIndex: config ? config.sea : (opts.seaIndex || 0),
    rng: makeRng(((config ? config.seed : 77) * 31 + index + 5) >>> 0),
    time: 0, si: 0, ci: 0, idleSpawnT: 1, idleCrateT: 5, nextId: 1,
    // force des ennemis : celle du niveau, ou en mode tranquille calée sur le joueur (pour l'animation)
    hpUnit: idle ? playerDps * 1.0 : dpsRef * LEVEL_SCALE.hpPerDps,
    dmgUnit: ref.hp * LEVEL_SCALE.dmgPerHp,
    lootUnit: lootUnit(index),
    px: W / 2, py: Math.round(H * 0.75), hp: stats.hp, maxHp: stats.hp, fireT: 0,
    enemies: [], bullets: [], shots: [], crates: [], barrels: [],
    cooldowns: powers.map(() => 0),
    loot: { gold: 0, wood: 0, cloth: 0, iron: 0 },
    prisoner: false, outcome: null, kills: 0,
  };
}

export function spawnEnemy(L, type, x, y = -40) {
  const d = ENEMIES[type];
  const e = { id: L.nextId++, type, x, y, baseX: x, hp: d.hp * L.hpUnit, maxHp: d.hp * L.hpUnit, t: 0,
    r: d.radius, phase: 0, vx: (L.rng() < 0.5 ? -1 : 1) * 25, vy: 0, fireT: 1 + L.rng() * 1.5,
    stopY: L.H * 0.75 - 110 - L.rng() * 100, volleys: 0, flash: 0 };
  L.enemies.push(e);
  return e;
}

const dist = (a, b, x, y) => Math.hypot(a - x, b - y);

function hurt(L, dmg, ev) {
  if (L.idle || L.outcome) return;
  L.hp = Math.max(0, L.hp - dmg);
  ev.push({ type: 'hurt', dmg });
}

function fireAt(L, x, y, tx, ty, dmg, speed = LEVEL_SCALE.enemyBulletSpeed) {
  const d = Math.max(1, dist(x, y, tx, ty));
  L.bullets.push({ x, y, vx: (tx - x) / d * speed, vy: (ty - y) / d * speed, dmg });
}

function sink(L, e, ev) {
  const d = ENEMIES[e.type];
  const m = L.lootUnit * d.loot * L.stats.lootMult;
  const loot = { gold: LEVEL_LOOT.gold * m, wood: 0, cloth: 0, iron: 0 };
  MATS.forEach(k => { loot[k] = LEVEL_LOOT.material * m / 3; });
  L.kills++;
  if (!L.idle) {
    for (const k in loot) L.loot[k] += loot[k];
    if (d.kind === 'ship' && !L.prisoner && L.rng() < PRISONER.chance) { L.prisoner = true; ev.push({ type: 'prisoner', x: e.x, y: e.y }); }
  }
  ev.push({ type: 'sunk', x: e.x, y: e.y, enemy: e.type, loot });
  if (d.kind === 'boss' && !L.idle) { L.enemies.length = 0; L.bullets.length = 0; win(L, ev); }
}

function win(L, ev) { if (!L.outcome) { L.outcome = 'win'; ev.push({ type: 'win' }); } }

function damageEnemy(L, e, dmg, ev) {
  if (e.hp <= 0) return;
  e.hp -= dmg; e.flash = 0.12;
  ev.push({ type: 'hit', x: e.x, y: e.y, dmg });
  if (e.hp <= 0) { L.enemies.splice(L.enemies.indexOf(e), 1); sink(L, e, ev); }
}

function usePower(L, slot, ev) {
  const id = L.powers[slot];
  if (!id || L.cooldowns[slot] > 0) return;
  const P = POWERS[id];
  if (id === 'broadside') {
    for (const e of L.enemies.slice()) {
      if (Math.abs(e.x - L.px) < P.width / 2 && e.y < L.py && e.y > -20) damageEnemy(L, e, L.stats.damage * P.dmgMult, ev);
    }
  } else if (id === 'repair') {
    L.hp = Math.min(L.maxHp, L.hp + L.maxHp * P.healPct);
  } else if (id === 'barrel') {
    L.barrels.push({ x: L.px, y: L.py - 20 });
  }
  L.cooldowns[slot] = P.cooldown;
  ev.push({ type: 'power', id, slot });
}

function updateEnemy(L, e, dt, ev) {
  const d = ENEMIES[e.type];
  const dmg = L.dmgUnit * d.damage;
  e.t += dt; e.flash = Math.max(0, e.flash - dt);
  if (d.behavior === 'shoot') {
    if (e.y < e.stopY) e.y += d.speed * dt;
    else {
      e.x += e.vx * dt;
      if (e.x < 30 || e.x > W - 30) { e.vx = -e.vx; e.x = Math.min(W - 30, Math.max(30, e.x)); }
      e.fireT -= dt;
      if (e.fireT <= 0) { fireAt(L, e.x, e.y + e.r, L.px, L.py, dmg); e.fireT = 2.4 + L.rng() * 0.8; ev.push({ type: 'enemyShot', x: e.x, y: e.y }); }
    }
  } else if (d.behavior === 'charge') {
    if (e.phase === 0) {
      e.y += d.speed * dt;
      if (e.y > L.H * 0.22) {
        const dd = Math.max(1, dist(e.x, e.y, L.px, L.py));
        e.vx = (L.px - e.x) / dd * d.speed * 2.2; e.vy = (L.py - e.y) / dd * d.speed * 2.2; e.phase = 1;
      }
    } else { e.x += e.vx * dt; e.y += e.vy * dt; }
    if (dist(e.x, e.y, L.px, L.py) < e.r + PLAYER_R) { hurt(L, dmg * 2, ev); return 'gone'; }
  } else if (d.behavior === 'drift') {
    e.y += d.speed * dt;
    e.x = e.baseX + Math.sin(e.t * 1.5) * 30;
    if (dist(e.x, e.y, L.px, L.py) < e.r + PLAYER_R) { hurt(L, dmg * 1.5, ev); return 'gone'; }
  } else if (d.behavior === 'boss') {
    if (e.y < L.H * 0.2) e.y += d.speed * dt;
    else {
      e.x = W / 2 + Math.sin(e.t * 0.6) * 110;
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.volleys++;
        const n = e.volleys % 2 ? 5 : 3;
        const base = Math.atan2(L.py - e.y, L.px - e.x);
        const sp = LEVEL_SCALE.enemyBulletSpeed * LEVEL_SCALE.bossBulletMult;
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.3;
          L.bullets.push({ x: e.x, y: e.y + e.r * 0.6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg });
        }
        if (e.volleys % 3 === 0) { const types = SEAS[L.seaIndex].enemies; spawnEnemy(L, types[e.volleys % 2], e.x, e.y + e.r); }
        e.fireT = 2.6;
        ev.push({ type: 'enemyShot', x: e.x, y: e.y });
      }
    }
  }
  if (e.y > L.H + 60 || e.x < -80 || e.x > W + 80) return 'gone';
  return null;
}

function substep(L, dt, input, ev) {
  L.time += dt;
  // apparitions
  if (L.idle) {
    L.idleSpawnT -= dt; L.idleCrateT -= dt;
    if (L.idleSpawnT <= 0 && L.enemies.length < 4) {
      const types = SEAS[L.seaIndex].enemies;
      spawnEnemy(L, types[L.rng() < 0.6 ? 0 : 1], 30 + L.rng() * 300);
      L.idleSpawnT = 2.8;
    }
    if (L.idleCrateT <= 0) { L.crates.push({ x: 30 + L.rng() * 300, y: -20, kind: CRATE_KINDS[Math.floor(L.rng() * 4)], amount: 0 }); L.idleCrateT = 7; }
  } else {
    const cf = L.config;
    while (L.si < cf.spawns.length && cf.spawns[L.si].t <= L.time) { const s = cf.spawns[L.si++]; spawnEnemy(L, s.type, s.x); }
    while (L.ci < cf.crates.length && cf.crates[L.ci].t <= L.time) {
      const c = cf.crates[L.ci++];
      const base = c.kind === 'gold' ? LEVEL_LOOT.gold : LEVEL_LOOT.material;
      L.crates.push({ x: c.x, y: -20, kind: c.kind, amount: Math.max(1, Math.round(base * 3 * L.lootUnit * L.stats.lootMult)) });
    }
  }
  // déplacement du joueur
  if (input.targetX != null) {
    const tx = Math.min(W - 20, Math.max(20, input.targetX));
    const step = L.stats.speed * dt;
    L.px += Math.max(-step, Math.min(step, tx - L.px));
  }
  // ennemis
  for (const e of L.enemies.slice()) {
    if (updateEnemy(L, e, dt, ev) === 'gone') { const i = L.enemies.indexOf(e); if (i >= 0) L.enemies.splice(i, 1); }
  }
  // boulets ennemis
  for (let i = L.bullets.length - 1; i >= 0; i--) {
    const b = L.bullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (dist(b.x, b.y, L.px, L.py) < PLAYER_R) { hurt(L, b.dmg, ev); L.bullets.splice(i, 1); continue; }
    if (b.y > L.H + 20 || b.y < -40 || b.x < -20 || b.x > W + 20) L.bullets.splice(i, 1);
  }
  // tirs du joueur (visée automatique sur l'ennemi le plus proche à portée)
  L.fireT -= dt;
  if (L.fireT <= 0) {
    let best = null, bd = Infinity;
    for (const e of L.enemies) {
      if (e.y < -10) continue;
      const dd = dist(e.x, e.y, L.px, L.py);
      if (dd <= L.stats.range && dd < bd) { bd = dd; best = e; }
    }
    if (best) {
      L.shots.push({ x: L.px, y: L.py - 16, target: best.id, vx: 0, vy: -LEVEL_SCALE.shotSpeed, dmg: L.stats.damage });
      L.fireT = 1 / L.stats.fireRate;
      ev.push({ type: 'shot', x: L.px, y: L.py });
    }
  }
  for (let i = L.shots.length - 1; i >= 0; i--) {
    const s = L.shots[i];
    const t = L.enemies.find(e => e.id === s.target);
    if (t) { const dd = Math.max(1, dist(s.x, s.y, t.x, t.y)); s.vx = (t.x - s.x) / dd * LEVEL_SCALE.shotSpeed; s.vy = (t.y - s.y) / dd * LEVEL_SCALE.shotSpeed; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    const hit = t && dist(s.x, s.y, t.x, t.y) < t.r ? t : null;
    if (hit) { L.shots.splice(i, 1); damageEnemy(L, hit, s.dmg, ev); continue; }
    if (s.y < -50 || s.y > L.H + 50 || s.x < -50 || s.x > W + 50) L.shots.splice(i, 1);
  }
  // tonneaux explosifs
  for (let i = L.barrels.length - 1; i >= 0; i--) {
    const b = L.barrels[i];
    b.y -= 200 * dt;
    const touch = L.enemies.some(e => dist(b.x, b.y, e.x, e.y) < e.r + 12);
    if (touch || b.y < 0) {
      L.barrels.splice(i, 1);
      ev.push({ type: 'explode', x: b.x, y: b.y });
      for (const e of L.enemies.slice()) if (dist(b.x, b.y, e.x, e.y) < POWERS.barrel.radius + e.r) damageEnemy(L, e, L.stats.damage * POWERS.barrel.dmgMult, ev);
    }
  }
  // caisses
  for (let i = L.crates.length - 1; i >= 0; i--) {
    const c = L.crates[i];
    c.y += LEVEL_SCALE.scroll * dt;
    if (dist(c.x, c.y, L.px, L.py) < 20 + L.stats.magnet) {
      L.crates.splice(i, 1);
      if (!L.idle) L.loot[c.kind] += c.amount;
      ev.push({ type: 'crate', x: c.x, y: c.y, kind: c.kind, amount: c.amount });
      continue;
    }
    if (c.y > L.H + 30) L.crates.splice(i, 1);
  }
  // pouvoirs
  for (let i = 0; i < L.cooldowns.length; i++) L.cooldowns[i] = Math.max(0, L.cooldowns[i] - dt);
  if (input.power != null) { usePower(L, input.power, ev); input = { ...input, power: null }; }
  // fin du niveau
  if (!L.idle && !L.outcome) {
    if (L.hp <= 0) { L.outcome = 'lose'; ev.push({ type: 'lose' }); }
    else if (L.si >= L.config.spawns.length && L.enemies.length === 0) win(L, ev);
  }
  return input;
}

export function stepLevel(L, dt, input) {
  const ev = [];
  let left = dt, inp = { ...input };
  while (left > 1e-9 && !L.outcome) {
    const h = Math.min(STEP, left);
    inp = substep(L, h, inp, ev);
    left -= h;
  }
  return ev;
}

// Pilote automatique simple (équilibrage, tests, animation du mode tranquille)
// skill.reaction = secondes d'anticipation (un joueur moyen voit venir les boulets plus tard)
export function autoPilot(L, skill = {}) {
  const look = skill.reaction ?? 1.4;
  // 1) position souhaitée : une caisse proche, sinon sous l'ennemi le plus avancé
  let want = W / 2;
  const crate = L.crates.filter(c => c.y > L.H * 0.3 && c.y < L.py + 10)
    .sort((a, b) => Math.abs(a.x - L.px) - Math.abs(b.x - L.px))[0];
  if (crate) want = crate.x;
  else {
    const e = L.enemies.filter(e => e.y > -10).sort((a, b) => b.y - a.y)[0];
    if (e) want = e.x + (ENEMIES[e.type].behavior === 'shoot' || ENEMIES[e.type].kind === 'boss' ? 45 : 0);
  }
  // 2) dangers : où passeront les boulets et les ennemis qui foncent quand ils arriveront à notre hauteur
  const threats = [];
  for (const b of L.bullets) {
    if (b.vy <= 0 || b.y > L.py + 10) continue;
    const tt = (L.py - b.y) / b.vy;
    if (tt < look) threats.push({ x: b.x + b.vx * tt, tt, r: PLAYER_R + 6 });
  }
  for (const e of L.enemies) {
    const d = ENEMIES[e.type];
    if (d.behavior === 'charge' && e.phase === 1 && e.vy > 0 && e.y < L.py) {
      const tt = (L.py - e.y) / e.vy;
      if (tt < look) threats.push({ x: e.x + e.vx * tt, tt, r: e.r + 24 });
    } else if (d.behavior === 'drift' && e.y > L.py - 120 && e.y < L.py + 20) threats.push({ x: e.x, tt: 0.5, r: e.r + 26 });
  }
  const reach = (x) => Math.abs(x - L.px) / L.stats.speed;   // temps pour y aller
  const safe = (x) => threats.every(t => Math.abs(t.x - x) > t.r || reach(x) > t.tt + 0.3);
  // 3) la position sûre la plus proche de la position souhaitée
  let targetX = L.px;
  if (!safe(L.px) || Math.abs(want - L.px) > 4) {
    let best = null, bs = Infinity;
    for (let x = 20; x <= W - 20; x += 10) {
      const danger = threats.some(t => Math.abs(t.x - x) <= t.r);
      if (danger) continue;
      // il faut aussi pouvoir y aller sans traverser un boulet qui arrive très vite
      const crossing = threats.some(t => t.tt < reach(x) + 0.15 && (t.x - L.px) * (t.x - x) < 0);
      if (crossing) continue;
      const score = Math.abs(x - want) + Math.abs(x - L.px) * 0.3;
      if (score < bs) { bs = score; best = x; }
    }
    if (best !== null) targetX = best;
  }
  let power = null;
  for (let i = 0; i < L.powers.length && power === null; i++) {
    const id = L.powers[i];
    if (!id || L.cooldowns[i] > 0) continue;
    if (id === 'repair' && L.hp < L.maxHp * 0.5) power = i;
    if (id === 'broadside') {
      const inBand = L.enemies.filter(e => Math.abs(e.x - L.px) < POWERS.broadside.width / 2 && e.y < L.py && e.y > -20);
      if (inBand.length >= 2 || inBand.some(e => ENEMIES[e.type].kind === 'boss')) power = i;
    }
    if (id === 'barrel' && L.enemies.some(e => e.y > 0 && Math.abs(e.x - L.px) < 60)) power = i;
  }
  return { targetX, power };
}
