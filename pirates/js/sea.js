// L'océan à l'écran : mode tranquille, bandeau « Niveau N », niveau piloté au doigt, effets.
import { SHIPS, SEAS, ENEMIES, POWERS, RES_ICON, LEVEL_SCALE } from './data.js?v=20261205195333';
import { shipStats, tickIdle, levelSea, isBossLevel } from './engine.js?v=20261205195333';
import { pirateDef } from './crew.js?v=20261205195333';
import { levelConfig, createLevel, stepLevel, autoPilot } from './sim.js?v=20261205195333';
import * as A from './art.js?v=20261205195333';

const W = 360;
const BANNER_TIME = 1.6;
const K = LEVEL_SCALE.drawScale;   // taille des dessins (les zones de collision de sim.js sont à la même échelle)

export function createSea(canvas, getState, callbacks) {
  const ctx = canvas.getContext('2d');
  let H = 640, scale = 1, dpr = 1;
  let mode = 'idle';            // 'idle' | 'banner' | 'level' | 'ending'
  let L = null;                 // simulation en cours (tranquille ou niveau)
  let levelIndex = 0, bannerT = 0, endT = 0, endResult = null;
  let steered = false;           // le joueur a-t-il déjà touché l'écran pendant ce niveau ?
  const hintVisible = () => (mode === 'banner' || mode === 'level') && !steered && getState().progress.cleared < 2;
  let input = { targetX: null, power: null };
  let pointerId = null;
  let t = 0, scroll = 0, last = 0, idleAcc = 0, shake = 0, hurtFlash = 0;
  let pendingGain = { gold: 0, wood: 0, cloth: 0, iron: 0 };
  let islandY = null;
  const fx = [];                // effets : {kind, x, y, age, ...}
  const texts = [];             // textes flottants

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    scale = canvas.width / W;
    const newH = Math.round(canvas.height / scale);
    if (newH !== H) { H = newH; if (mode === 'idle') startIdle(); }
  }

  function crewJobs(state) {
    return state.crew.aboard.map(id => (id ? pirateDef(id).job : null));
  }

  function seaOfProgress(state) { return levelSea(Math.min(state.progress.cleared, 29)); }

  function startIdle() {
    const state = getState();
    const st = shipStats(state);
    L = createLevel(null, st, state.powers, { idle: true, seaIndex: seaOfProgress(state), height: H });
    mode = 'idle';
  }

  function startLevel(index) {
    if (mode !== 'idle') return false;
    const state = getState();
    levelIndex = index;
    L = createLevel(levelConfig(index, (state.seed + index * 101 + (state.rolls || 0)) >>> 0), shipStats(state), state.powers, { height: H });
    mode = 'banner'; bannerT = 0; steered = false;
    input = { targetX: null, power: null };
    fx.length = 0; texts.length = 0;
    return true;
  }

  function endLevel(outcome) {
    const result = { index: levelIndex, outcome, loot: { ...L.loot }, prisoner: L.prisoner, seconds: L.time };
    mode = 'idle';
    startIdle();
    callbacks.onLevelEnd && callbacks.onLevelEnd(result);
    return result;
  }

  function abandon() {
    if (mode === 'banner' || mode === 'level' || mode === 'ending') {
      if (mode === 'ending') return endLevel(endResult);
      return endLevel('abandon');
    }
    return null;
  }

  // ---------- Contrôle au doigt ----------
  function toWorld(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H };
  }
  function powerButtons() {
    if (!L || L.idle) return [];
    return L.powers.map((id, i) => ({ id, i, x: W - 46 - i * 70, y: H - 52, r: 28 })).filter(b => b.id);
  }
  canvas.addEventListener('pointerdown', (ev) => {
    if (mode !== 'level' && mode !== 'banner') return;
    const p = toWorld(ev);
    const btn = powerButtons().find(b => Math.hypot(b.x - p.x, b.y - p.y) < b.r + 6);
    if (btn) { input.power = btn.i; ev.preventDefault(); return; }
    pointerId = ev.pointerId;
    steered = true;
    input.targetX = p.x;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* rien */ }
    ev.preventDefault();
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (pointerId !== ev.pointerId || (mode !== 'level' && mode !== 'banner')) return;
    input.targetX = toWorld(ev).x;
  });
  const release = (ev) => { if (pointerId === ev.pointerId) pointerId = null; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  // ---------- Effets ----------
  function addText(x, y, text, color = '#fff', size = 14) { texts.push({ x, y, text, color, size, age: 0 }); }
  function fmt(n) { return n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 100 ? Math.round(n) : Math.round(n * 10) / 10; }

  function handleEvents(events) {
    for (const e of events) {
      if (e.type === 'hit') fx.push({ kind: 'splash', x: e.x + (Math.random() - 0.5) * 10, y: e.y, age: 0 });
      else if (e.type === 'sunk') {
        const big = ENEMIES[e.enemy].kind === 'boss';
        fx.push({ kind: 'boom', x: e.x, y: e.y, age: 0, size: big ? 2.4 : 1 });
        if (!L.idle) addText(e.x, e.y - 10, '+' + fmt(e.loot.gold) + ' ' + RES_ICON.gold, '#ffe066');
        else showPendingGain(e.x, e.y - 10);
      } else if (e.type === 'crate') {
        if (!L.idle) addText(e.x, e.y - 12, '+' + fmt(e.amount) + ' ' + RES_ICON[e.kind], '#ffffff');
        else showPendingGain(e.x, e.y - 12);
        fx.push({ kind: 'splash', x: e.x, y: e.y, age: 0 });
      } else if (e.type === 'hurt') { shake = 0.25; hurtFlash = 0.3; }
      else if (e.type === 'explode') fx.push({ kind: 'boom', x: e.x, y: e.y, age: 0, size: 1.8 });
      else if (e.type === 'power') {
        addText(L.px, L.py - 50, POWERS[e.id].name + ' !', '#ffd43b', 16);
        if (e.id === 'broadside') fx.push({ kind: 'broadside', x: L.px, y: L.py, age: 0 });
        if (e.id === 'repair') fx.push({ kind: 'heal', x: L.px, y: L.py, age: 0 });
      } else if (e.type === 'prisoner') addText(e.x, e.y - 24, 'Prisonnier libéré !', '#9be15d', 15);
      else if (e.type === 'win' || e.type === 'lose') { mode = 'ending'; endT = 0; endResult = e.type; }
    }
  }

  // En mode tranquille, les gains (calculés à la seconde) s'affichent quand le bateau coule un ennemi
  function showPendingGain(x, y) {
    const parts = [];
    for (const k of ['gold', 'wood', 'cloth', 'iron']) {
      if (pendingGain[k] >= 1) { parts.push('+' + fmt(pendingGain[k]) + RES_ICON[k]); pendingGain[k] = pendingGain[k] % 1; }
    }
    if (parts.length) addText(x, y, parts.slice(0, 2).join(' '), '#ffe066', 13);
  }

  // ---------- Boucle ----------
  function update(dt) {
    const state = getState();
    t += dt;
    scroll += dt * (mode === 'level' ? 60 : 40);
    shake = Math.max(0, shake - dt); hurtFlash = Math.max(0, hurtFlash - dt);
    if (islandY !== null) { islandY += dt * 40; if (islandY > H + 120) islandY = null; }
    if (mode === 'idle') {
      idleAcc += dt;
      while (idleAcc >= 1) {
        idleAcc -= 1;
        const g = tickIdle(state, 1);
        for (const k in g) pendingGain[k] += g[k];
        callbacks.onGain && callbacks.onGain(g);
      }
      handleEvents(stepLevel(L, dt, autoPilot(L, { reaction: 1 })));
    } else if (mode === 'banner') {
      bannerT += dt;
      if (bannerT >= BANNER_TIME) mode = 'level';
    } else if (mode === 'level') {
      const ev = stepLevel(L, dt, input);
      input.power = null;
      handleEvents(ev);
      callbacks.onLevelTick && callbacks.onLevelTick(L);
    } else if (mode === 'ending') {
      endT += dt;
      if (endT > 1.2) endLevel(endResult);
    }
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].age += dt; if (fx[i].age > 0.8) fx.splice(i, 1); }
    for (let i = texts.length - 1; i >= 0; i--) { const x = texts[i]; x.age += dt; x.y -= dt * 28; if (x.age > 1.3) texts.splice(i, 1); }
  }

  function draw() {
    const state = getState();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 6 * shake * 4, (Math.random() - 0.5) * 6 * shake * 4);
    const seaIdx = mode === 'idle' || !L ? seaOfProgress(state) : L.seaIndex;
    A.drawSea(ctx, W, H, scroll, seaIdx, t);
    if (islandY !== null) A.drawIsland(ctx, 70, islandY, 1, t);
    if (!L) return;
    for (const c of L.crates) { ctx.save(); ctx.translate(c.x, c.y); ctx.scale(K, K); A.drawCrate(ctx, 0, 0, t, c.kind); ctx.restore(); }
    for (const e of L.enemies) A.drawEnemy(ctx, e.type, e.x, e.y, K, t + e.id, e.flash);
    for (const b of L.barrels) A.drawBarrel(ctx, b.x, b.y, t);
    if (mode !== 'ending' || endResult === 'win') {
      A.drawShip(ctx, SHIPS[state.ship.model].id, L.px, L.py, K, t, crewJobs(state));
    }
    for (const s of L.shots) A.drawBullet(ctx, s.x, s.y, false);
    for (const b of L.bullets) A.drawBullet(ctx, b.x, b.y, true);
    for (const f of fx) {
      if (f.kind === 'splash') A.drawSplash(ctx, f.x, f.y, f.age);
      else if (f.kind === 'boom') A.drawExplosion(ctx, f.x, f.y, f.age, f.size);
      else if (f.kind === 'broadside') {
        ctx.save(); ctx.globalAlpha = Math.max(0, 0.5 - f.age);
        ctx.fillStyle = '#ffd43b'; ctx.fillRect(f.x - POWERS.broadside.width / 2, 0, POWERS.broadside.width, f.y); ctx.restore();
      } else if (f.kind === 'heal') {
        ctx.save(); ctx.globalAlpha = Math.max(0, 0.8 - f.age);
        ctx.beginPath(); ctx.arc(f.x, f.y, 20 + f.age * 50, 0, Math.PI * 2); ctx.strokeStyle = '#9be15d'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
      }
    }
    for (const x of texts) {
      ctx.save(); ctx.globalAlpha = Math.min(1, 1.6 - x.age);
      ctx.font = `800 ${x.size}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(30,15,5,0.8)'; ctx.strokeText(x.text, x.x, x.y);
      ctx.fillStyle = x.color; ctx.fillText(x.text, x.x, x.y); ctx.restore();
    }
    if (hurtFlash > 0) { ctx.fillStyle = `rgba(230,57,70,${hurtFlash * 0.8})`; ctx.fillRect(-10, -10, W + 20, H + 20); }
    if (mode !== 'idle') drawLevelHud(state);
  }

  function bar(x, y, w, h, frac, col) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fillStyle = 'rgba(20,10,5,0.55)'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * frac), h - 4, (h - 4) / 2); ctx.fillStyle = col; ctx.fill();
    ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.strokeStyle = '#3a1d0b'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  function drawLevelHud(state) {
    // points de vie du bateau, juste sous le bateau
    bar(L.px - 28, L.py + 70, 56, 9, L.hp / L.maxHp, L.hp / L.maxHp > 0.35 ? '#5ad16a' : '#ff6b6b');
    // barre de vie du boss
    const boss = L.enemies.find(e => ENEMIES[e.type].kind === 'boss');
    if (boss) {
      bar(40, 64, W - 80, 14, boss.hp / boss.maxHp, '#e63946');
      ctx.font = '800 12px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3a1d0b'; ctx.lineWidth = 3;
      ctx.strokeText(ENEMIES[boss.type].name, W / 2, 60); ctx.fillText(ENEMIES[boss.type].name, W / 2, 60);
    }
    // boutons de pouvoir avec leur recharge
    for (const b of powerButtons()) {
      const P = POWERS[b.id], cd = L.cooldowns[b.i], ready = cd <= 0;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = ready ? '#ffd43b' : '#8a7a5a'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#3a1d0b'; ctx.stroke();
      if (!ready) {
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.arc(b.x, b.y, b.r - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (cd / P.cooldown));
        ctx.closePath(); ctx.fillStyle = 'rgba(20,10,5,0.45)'; ctx.fill();
      }
      ctx.font = '24px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(P.icon, b.x, b.y + 1); ctx.textBaseline = 'alphabetic';
    }
    // aide au pilotage pour les premiers niveaux, jusqu'au premier geste
    if (hintVisible()) {
      const y = Math.min(H - 130, L.py - 105);
      ctx.save();
      ctx.beginPath(); ctx.roundRect(W / 2 - 128, y - 22, 256, 40, 20);
      ctx.fillStyle = 'rgba(244,227,193,0.95)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#3a1d0b'; ctx.stroke();
      ctx.fillStyle = '#3a1d0b'; ctx.font = '800 16px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Glisse le doigt pour diriger', W / 2 + 14, y - 1);
      ctx.font = '22px system-ui';
      ctx.fillText('👆', W / 2 - 104 + Math.sin(t * 4) * 6, y);
      ctx.restore();
    }
    // bandeau « Niveau N »
    if (mode === 'banner') {
      const k = bannerT < 0.35 ? bannerT / 0.35 : bannerT > BANNER_TIME - 0.35 ? (BANNER_TIME - bannerT) / 0.35 : 1;
      const y = H * 0.36 - (1 - k) * 60;
      ctx.save(); ctx.globalAlpha = Math.max(0, k);
      ctx.beginPath(); ctx.roundRect(30, y - 38, W - 60, 76, 18);
      ctx.fillStyle = isBossLevel(levelIndex) ? '#9b1d20' : '#f4e3c1'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = '#3a1d0b'; ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillStyle = isBossLevel(levelIndex) ? '#ffe066' : '#3a1d0b';
      const sea = levelSea(levelIndex);
      if (isBossLevel(levelIndex)) {
        ctx.font = '900 30px system-ui'; ctx.fillText('BOSS !', W / 2, y + 2);
        ctx.font = '700 15px system-ui'; ctx.fillText(ENEMIES[SEAS[sea].boss].name, W / 2, y + 24);
      } else {
        ctx.font = '900 30px system-ui'; ctx.fillText('Niveau ' + (levelIndex % 10 + 1), W / 2, y + 2);
        ctx.font = '700 15px system-ui'; ctx.fillText(SEAS[sea].name, W / 2, y + 24);
      }
      ctx.restore();
    }
  }

  function frame(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  if (getState().progress.cleared === 0) islandY = H * 0.62;
  startIdle();
  requestAnimationFrame(frame);

  return {
    startLevel,
    abandon,
    refresh() { if (mode === 'idle') startIdle(); },
    isInLevel() { return mode !== 'idle'; },
    get level() { return L; },
    hintVisible,
  };
}
