// Dessins du jeu, style « cartoon doux » : formes rondes, dégradés doux, contours fins et foncés.
// Toutes les fonctions dessinent centré sur (x, y), en unités du monde (360 de large).
// Les bateaux du joueur pointent vers le haut ; les ennemis viennent du haut et regardent vers le bas.

const INK = '#3a1d0b';
const SEA_COLORS = [
  { top: '#41d3f2', bottom: '#1670c4', wave: 'rgba(255,255,255,0.45)', shallow: '#7fe3f5' },   // Lagon turquoise
  { top: '#69b3c4', bottom: '#28507a', wave: 'rgba(235,245,255,0.40)', shallow: '#9fd2dd' },   // Mer des brumes
  { top: '#2f73c0', bottom: '#121c4f', wave: 'rgba(180,220,255,0.35)', shallow: '#5a9be0' },   // Abysses
];
const JOB_COLORS = { gunner: '#e63946', carpenter: '#a0632b', topman: '#2ec4b6', quartermaster: '#f4b740', lookout: '#3a86ff' };

function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}
function rad(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}
function stroke(ctx, w = 1.6, c = INK) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }

// Coque en amande, proue en haut
function hullPath(ctx, w, h) {
  const hw = w / 2, hh = h / 2;
  ctx.beginPath();
  ctx.moveTo(0, -hh);
  ctx.bezierCurveTo(hw * 0.95, -hh * 0.7, hw * 1.05, -hh * 0.1, hw * 0.95, hh * 0.55);
  ctx.bezierCurveTo(hw * 0.9, hh * 0.85, hw * 0.5, hh, 0, hh);
  ctx.bezierCurveTo(-hw * 0.5, hh, -hw * 0.9, hh * 0.85, -hw * 0.95, hh * 0.55);
  ctx.bezierCurveTo(-hw * 1.05, -hh * 0.1, -hw * 0.95, -hh * 0.7, 0, -hh);
  ctx.closePath();
}

function shadow(ctx, rx, ry, dx = 5, dy = 6) {
  ctx.beginPath(); ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(5,40,90,0.25)'; ctx.fill();
}

function wake(ctx, w, h, t) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineCap = 'round';
  const wob = Math.sin(t * 6) * 1.5;
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-w * 0.22, h * 0.44); ctx.quadraticCurveTo(-w * 0.38, h * 0.6, -w * 0.62 + wob, h * 0.82); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.22, h * 0.44); ctx.quadraticCurveTo(w * 0.38, h * 0.6, w * 0.62 - wob, h * 0.82); ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-w * 0.32, -h * 0.4); ctx.quadraticCurveTo(0, -h * 0.62, w * 0.32, -h * 0.4); ctx.stroke();
  ctx.restore();
}

// Voile carrée vue de trois quarts : une bande bombée, au-dessus du pont (la hauteur la décale vers le haut)
function squareSail(ctx, cx, cy, w, h, t, colors) {
  const billow = 3 + Math.sin(t * 2.2) * 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy - h / 2);
  ctx.quadraticCurveTo(cx, cy - h / 2 - h * 0.35, cx + w / 2, cy - h / 2);
  ctx.lineTo(cx + w / 2 - 2, cy + h / 2);
  ctx.quadraticCurveTo(cx, cy + h / 2 + billow, cx - w / 2 + 2, cy + h / 2);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, cy - h / 2, 0, cy + h / 2, [[0, colors[0]], [1, colors[1]]]);
  ctx.fill(); stroke(ctx, 1.4);
  // reflet
  ctx.beginPath(); ctx.moveTo(cx - w * 0.32, cy - h * 0.22); ctx.quadraticCurveTo(cx, cy - h * 0.42, cx + w * 0.32, cy - h * 0.22);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.stroke();
}

function flag(ctx, x, y, t, color = '#e63946') {
  const f = Math.sin(t * 7) * 1.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 6, y - 3 + f, x + 12, y - 2 + f); ctx.lineTo(x, y - 7); ctx.closePath();
  ctx.fillStyle = color; ctx.fill(); stroke(ctx, 1.1);
}

function mast(ctx, x, y0, y1) {
  ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.lineWidth = 3; ctx.strokeStyle = '#5a3416'; ctx.lineCap = 'round'; ctx.stroke();
}

function cannon(ctx, x, y, dir) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.roundRect(dir > 0 ? 0 : -7, -2.5, 7, 5, 2);
  ctx.fillStyle = '#2d2d2d'; ctx.fill(); stroke(ctx, 1);
  ctx.restore();
}

// ---------- Bateaux du joueur ----------
export function drawShip(ctx, modelId, x, y, scale = 1, t = 0, crew = []) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  if (modelId === 'raft') drawRaft(ctx, t, crew);
  else if (modelId === 'boat') drawBoat(ctx, t, crew);
  else drawSloop(ctx, t, crew);
  ctx.restore();
}

function drawRaft(ctx, t, crew) {
  const bob = Math.sin(t * 2) * 0.8;
  wake(ctx, 36, 44, t);
  shadow(ctx, 22, 26);
  ctx.translate(0, bob);
  // rondins (avec leur flanc visible en bas)
  const logs = [-14, -7, 0, 7, 14];
  for (const lx of logs) {
    ctx.beginPath(); ctx.roundRect(lx - 3.6, -20 + 3, 7.2, 42, 3.6); ctx.fillStyle = '#6e3615'; ctx.fill();
  }
  for (const lx of logs) {
    ctx.beginPath(); ctx.roundRect(lx - 3.6, -21, 7.2, 41, 3.6);
    ctx.fillStyle = lin(ctx, lx - 3.6, 0, lx + 3.6, 0, [[0, '#d39a5c'], [0.5, '#c07d43'], [1, '#9e5f2b']]);
    ctx.fill(); stroke(ctx, 1.2);
    ctx.beginPath(); ctx.arc(lx, -18, 2, 0, Math.PI * 2); ctx.fillStyle = '#e8bf86'; ctx.fill();
  }
  // cordages
  ctx.strokeStyle = '#f1dfb8'; ctx.lineWidth = 2;
  for (const ly of [-12, 12]) { ctx.beginPath(); ctx.moveTo(-18, ly); ctx.lineTo(18, ly); ctx.stroke(); }
  drawCrewOnDeck(ctx, crew, [[-9, 8]]);
  mast(ctx, 0, 6, -16);
  squareSail(ctx, 0, -11, 30, 14, t, ['#ffffff', '#efd9ab']);
  flag(ctx, 0, -20, t);
}

function drawBoat(ctx, t, crew) {
  const w = 40, h = 72, bob = Math.sin(t * 2) * 0.8;
  wake(ctx, w, h, t);
  shadow(ctx, w * 0.55, h * 0.5);
  ctx.translate(0, bob);
  ctx.save(); ctx.translate(0, 5); hullPath(ctx, w, h); ctx.fillStyle = '#6e3615'; ctx.fill(); stroke(ctx, 1.6); ctx.restore();
  hullPath(ctx, w, h);
  ctx.fillStyle = lin(ctx, -w / 2, 0, w / 2, 0, [[0, '#b9692f'], [1, '#8e4a1f']]); ctx.fill(); stroke(ctx, 1.6);
  ctx.save(); ctx.scale(0.8, 0.86); hullPath(ctx, w, h);
  ctx.fillStyle = lin(ctx, 0, -h / 2, 0, h / 2, [[0, '#ecb877'], [1, '#d6995a']]); ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(150,90,40,0.55)'; ctx.lineWidth = 1;
  for (let py = -18; py <= 26; py += 8) { ctx.beginPath(); ctx.moveTo(-13, py); ctx.lineTo(13, py); ctx.stroke(); }
  drawCrewOnDeck(ctx, crew, [[-7, 16], [8, 22]]);
  mast(ctx, 0, 8, -20);
  squareSail(ctx, 0, -10, 38, 17, t, ['#ffffff', '#efd9ab']);
  ctx.beginPath(); ctx.arc(0, -10, 4, 0, Math.PI * 2); ctx.fillStyle = '#212529'; ctx.fill();
  flag(ctx, 0, -24, t);
}

function drawSloop(ctx, t, crew) {
  const w = 48, h = 100, bob = Math.sin(t * 2) * 0.8;
  wake(ctx, w, h, t);
  shadow(ctx, w * 0.55, h * 0.5);
  ctx.translate(0, bob);
  for (const cy of [-4, 14, 30]) { cannon(ctx, -w / 2 + 1, cy, -1); cannon(ctx, w / 2 - 1, cy, 1); }
  ctx.save(); ctx.translate(0, 6); hullPath(ctx, w, h); ctx.fillStyle = '#4f2a10'; ctx.fill(); stroke(ctx, 1.7); ctx.restore();
  hullPath(ctx, w, h);
  ctx.fillStyle = lin(ctx, -w / 2, 0, w / 2, 0, [[0, '#8f4a22'], [1, '#6a3415']]); ctx.fill(); stroke(ctx, 1.7);
  // liseré doré
  ctx.save(); ctx.scale(0.9, 0.93); hullPath(ctx, w, h); ctx.strokeStyle = '#f4b740'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
  ctx.save(); ctx.scale(0.8, 0.86); hullPath(ctx, w, h);
  ctx.fillStyle = lin(ctx, 0, -h / 2, 0, h / 2, [[0, '#efbf80'], [1, '#d39657']]); ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(150,90,40,0.55)'; ctx.lineWidth = 1;
  for (let py = -28; py <= 38; py += 8) { ctx.beginPath(); ctx.moveTo(-16, py); ctx.lineTo(16, py); ctx.stroke(); }
  drawCrewOnDeck(ctx, crew, [[-9, 24], [9, 30], [0, 40]]);
  // foc à l'avant
  ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(11, -26); ctx.quadraticCurveTo(2, -22, -9, -25); ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, -48, 0, -24, [[0, '#ffffff'], [1, '#efd9ab']]); ctx.fill(); stroke(ctx, 1.3);
  mast(ctx, 0, -2, -26);
  squareSail(ctx, 0, -18, 46, 16, t, ['#ffffff', '#efd9ab']);
  mast(ctx, 0, 22, 2);
  squareSail(ctx, 0, 8, 40, 14, t + 0.5, ['#ffffff', '#efd9ab']);
  ctx.beginPath(); ctx.arc(0, -18, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#212529'; ctx.fill();
  ctx.beginPath(); ctx.arc(-1.5, -19, 1, 0, Math.PI * 2); ctx.arc(1.5, -19, 1, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  flag(ctx, 0, -30, t);
}

function drawCrewOnDeck(ctx, crew, spots) {
  crew.forEach((c, i) => { if (c && spots[i]) drawPirate(ctx, c, spots[i][0], spots[i][1], 0.55); });
}

// ---------- Pirates (vus de dessus) ----------
// pirate = { id, job } ou un identifiant de métier
export function drawPirate(ctx, pirate, x, y, scale = 1) {
  const job = typeof pirate === 'string' ? pirate : pirate.job;
  const col = JOB_COLORS[job] || '#e63946';
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.beginPath(); ctx.ellipse(1.5, 2, 11, 9, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fill();
  // épaules
  ctx.beginPath(); ctx.ellipse(0, 3, 11, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = lin(ctx, 0, -4, 0, 10, [[0, '#ffffff'], [1, '#d9dde2']]); ctx.fill(); stroke(ctx, 1.4);
  ctx.beginPath(); ctx.moveTo(-10, 3); ctx.lineTo(10, 3); ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.stroke();
  // tête et bandana
  ctx.beginPath(); ctx.arc(0, -1, 7, 0, Math.PI * 2); ctx.fillStyle = '#f2c094'; ctx.fill(); stroke(ctx, 1.4);
  ctx.beginPath(); ctx.arc(0, -1, 7, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(0, -1); ctx.closePath();
  ctx.fillStyle = col; ctx.fill(); stroke(ctx, 1.2);
  ctx.beginPath(); ctx.arc(-4.5, -6, 1.3, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.8; ctx.fill(); ctx.globalAlpha = 1;
  ctx.restore();
}

// ---------- Ennemis ----------
let flashCanvas = null;
export function drawEnemy(ctx, type, x, y, scale = 1, t = 0, hurtFlash = 0) {
  const fn = ENEMY_DRAW[type];
  if (!fn) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  fn(ctx, t);
  ctx.restore();
  if (hurtFlash > 0 && typeof document !== 'undefined') {
    // éclair blanc quand l'ennemi est touché : on redessine l'ennemi à part, en blanc, par-dessus
    const m = ctx.getTransform();
    const k = Math.hypot(m.a, m.b) * scale, size = Math.ceil(180 * k);
    if (!flashCanvas) flashCanvas = document.createElement('canvas');
    if (flashCanvas.width < size) { flashCanvas.width = size; flashCanvas.height = size; }
    const f = flashCanvas.getContext('2d');
    f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, flashCanvas.width, flashCanvas.height);
    f.setTransform(k, 0, 0, k, size / 2, size / 2);
    fn(f, t);
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.globalCompositeOperation = 'source-atop'; f.fillStyle = '#fff'; f.fillRect(0, 0, size, size);
    f.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.globalAlpha = Math.min(0.75, hurtFlash * 6);
    ctx.drawImage(flashCanvas, 0, 0, size, size, x - size / 2 / (k / scale), y - size / 2 / (k / scale), size / (k / scale), size / (k / scale));
    ctx.restore();
  }
}

function enemyShip(ctx, t, o) {
  ctx.rotate(Math.PI);   // regarde vers le bas
  const { w, h } = o;
  wake(ctx, w, h, t);
  shadow(ctx, w * 0.55, h * 0.5, -5, -6);
  ctx.save(); ctx.translate(0, -5); hullPath(ctx, w, h); ctx.fillStyle = o.side; ctx.fill(); stroke(ctx, 1.6); ctx.restore();
  hullPath(ctx, w, h); ctx.fillStyle = lin(ctx, -w / 2, 0, w / 2, 0, [[0, o.hull[0]], [1, o.hull[1]]]); ctx.fill(); stroke(ctx, 1.6);
  ctx.save(); ctx.scale(0.78, 0.85); hullPath(ctx, w, h); ctx.fillStyle = o.deck; ctx.fill(); ctx.restore();
  if (o.cannons) for (const cy of o.cannons) { cannon(ctx, -w / 2 + 1, cy, -1); cannon(ctx, w / 2 - 1, cy, 1); }
  const sails = o.sails || [[0, -h * 0.12, w * 0.95, h * 0.24]];
  for (const [sx, sy, sw, sh] of sails) {
    mast(ctx, sx, sy + sh, sy - sh * 0.4);
    squareSail(ctx, sx, sy, sw, sh, t, o.sail);
  }
  // tête de mort sur la voile principale
  const [, sy0] = sails[0];
  ctx.save(); ctx.translate(0, sy0); ctx.rotate(Math.PI);
  ctx.beginPath(); ctx.arc(0, -1, 3.6, 0, Math.PI * 2); ctx.fillStyle = o.skull; ctx.fill();
  ctx.fillRect(-2, 1.5, 4, 2.5);
  ctx.restore();
}

function shark(ctx, t, o = {}) {
  const body = o.body || ['#9aa8b6', '#5d6c7b'], len = o.len || 40, wid = o.wid || 15;
  const sw = Math.sin(t * 8) * 0.18;
  ctx.beginPath(); ctx.ellipse(4, 6, wid * 0.7, len * 0.55, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(5,40,90,0.22)'; ctx.fill();
  // queue
  ctx.save(); ctx.translate(0, -len * 0.42); ctx.rotate(sw);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-wid * 0.6, -len * 0.25); ctx.quadraticCurveTo(0, -len * 0.12, wid * 0.6, -len * 0.25); ctx.closePath();
  ctx.fillStyle = body[1]; ctx.fill(); stroke(ctx, 1.4); ctx.restore();
  // nageoires
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * wid * 0.35, len * 0.05); ctx.quadraticCurveTo(s * wid * 1.1, len * 0.05, s * wid * 1.0, len * 0.28); ctx.lineTo(s * wid * 0.3, len * 0.18); ctx.closePath();
    ctx.fillStyle = body[1]; ctx.fill(); stroke(ctx, 1.3);
  }
  // corps (tête vers le bas)
  ctx.beginPath(); ctx.ellipse(0, 0, wid / 2, len / 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = lin(ctx, -wid / 2, 0, wid / 2, 0, [[0, body[0]], [1, body[1]]]); ctx.fill(); stroke(ctx, 1.5);
  if (o.bill) { ctx.beginPath(); ctx.moveTo(-1.5, len * 0.45); ctx.lineTo(0, len * 0.95); ctx.lineTo(1.5, len * 0.45); ctx.closePath(); ctx.fillStyle = body[1]; ctx.fill(); stroke(ctx, 1.2); }
  // aileron dorsal (hors de l'eau)
  ctx.beginPath(); ctx.moveTo(-2.5, -len * 0.12); ctx.quadraticCurveTo(0, -len * 0.05, 2.5, -len * 0.12); ctx.lineTo(0, len * 0.12); ctx.closePath();
  ctx.fillStyle = body[1]; ctx.fill(); stroke(ctx, 1.2);
  // yeux
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * wid * 0.3, len * 0.3, 1.6, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill(); }
  // écume autour
  ctx.beginPath(); ctx.ellipse(0, len * 0.1, wid * 0.9, len * 0.32, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}

function jelly(ctx, t) {
  const p = 1 + Math.sin(t * 3) * 0.06;
  ctx.strokeStyle = 'rgba(255,170,220,0.85)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(i * 4, 4);
    ctx.quadraticCurveTo(i * 5 + Math.sin(t * 4 + i) * 4, 14, i * 4 + Math.sin(t * 3 + i) * 5, 24); ctx.stroke();
  }
  ctx.save(); ctx.scale(p, 1 / p);
  ctx.beginPath(); ctx.ellipse(0, 0, 14, 12, 0, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, -4, -4, 2, 16, [[0, 'rgba(255,230,245,0.95)'], [1, 'rgba(232,110,190,0.85)']]); ctx.fill();
  stroke(ctx, 1.4, '#7a2a5c');
  ctx.beginPath(); ctx.arc(-5, -4, 3, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
  ctx.restore();
}

function crab(ctx, t) {
  const s = Math.sin(t * 3);
  ctx.beginPath(); ctx.ellipse(6, 8, 46, 34, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(5,40,90,0.25)'; ctx.fill();
  // pattes
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = (i - 1) * 0.45 + s * 0.1 * side;
    ctx.save(); ctx.translate(side * 30, -6 + i * 10); ctx.rotate(side * a);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(side * 18, -6); ctx.lineTo(side * 26, 4);
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = '#e35a2b'; ctx.stroke();
    ctx.restore();
  }
  // pinces (vers le bas, vers le joueur)
  for (const side of [-1, 1]) {
    ctx.save(); ctx.translate(side * 24, 24); ctx.rotate(side * (0.3 + s * 0.08));
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(side * 4, 16); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 4.5; ctx.strokeStyle = '#e35a2b'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(side * 5, 26, 11, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = lin(ctx, -10, 14, 10, 38, [[0, '#ff8a4c'], [1, '#c43d1a']]); ctx.fill(); stroke(ctx, 1.6);
    ctx.beginPath(); ctx.moveTo(side * 5, 30); ctx.lineTo(side * 5 + side * 3, 40); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
  }
  // carapace
  ctx.beginPath(); ctx.ellipse(0, 0, 36, 26, 0, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, -10, -10, 4, 40, [[0, '#ff9a5a'], [1, '#c43d1a']]); ctx.fill(); stroke(ctx, 1.8);
  ctx.fillStyle = 'rgba(255,220,180,0.55)';
  for (const [dx, dy, r] of [[-12, -8, 4], [6, -12, 3], [14, 2, 3.5], [-4, 6, 2.5]]) { ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill(); }
  // yeux
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 8, 18); ctx.lineTo(side * 10, 26); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.arc(side * 10, 28, 5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); stroke(ctx, 1.4);
    ctx.beginPath(); ctx.arc(side * 10, 29.5, 2.2, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
  }
}

function serpent(ctx, t) {
  // anneaux qui sortent de l'eau, tête vers le bas
  const rings = [[-30, -36], [18, -22], [-14, -4]];
  rings.forEach(([rx, ry], i) => {
    const wv = Math.sin(t * 2 + i) * 3;
    ctx.beginPath(); ctx.ellipse(rx + wv, ry + 6, 18, 6, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(5,40,90,0.3)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(rx + wv, ry, 16, 11, 0, Math.PI, 0);
    ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 10;
    ctx.strokeStyle = lin(ctx, rx - 16, ry, rx + 16, ry, [[0, '#4fd18b'], [1, '#1f8a5a']]); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(rx + wv, ry + 2, 22, 5, 0, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  });
  // cou et tête
  const hx = Math.sin(t * 1.5) * 6;
  ctx.beginPath(); ctx.moveTo(4, 2); ctx.quadraticCurveTo(10 + hx, 16, hx, 26);
  ctx.lineWidth = 17; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineWidth = 13; ctx.strokeStyle = '#2fae6e'; ctx.stroke();
  ctx.save(); ctx.translate(hx, 34);
  ctx.beginPath(); ctx.ellipse(0, 0, 16, 19, 0, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, -5, -6, 3, 20, [[0, '#7ae8a9'], [1, '#1f8a5a']]); ctx.fill(); stroke(ctx, 1.8);
  // crête
  ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(0, -26); ctx.lineTo(6, -16); ctx.closePath(); ctx.fillStyle = '#f4b740'; ctx.fill(); stroke(ctx, 1.3);
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(side * 7, 2, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#ffe14d'; ctx.fill(); stroke(ctx, 1.2);
    ctx.beginPath(); ctx.ellipse(side * 7, 2.5, 1.2, 3, 0, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 4, 14, 1.5, 0, Math.PI * 2); ctx.fillStyle = '#0d4a2e'; ctx.fill();
  }
  ctx.restore();
}

function kraken(ctx, t) {
  ctx.beginPath(); ctx.ellipse(6, 8, 60, 48, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(5,20,60,0.3)'; ctx.fill();
  // tentacules
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI * 0.05 + (i / 7) * Math.PI * 1.1;
    const wv = Math.sin(t * 2.5 + i) * 0.25;
    ctx.save(); ctx.rotate(a - Math.PI / 2 + wv * 0.3);
    ctx.beginPath(); ctx.moveTo(0, 14);
    ctx.bezierCurveTo(10 * Math.sin(t + i), 34, -14 * wv * 4, 48, 6 * Math.sin(t * 2 + i), 62);
    ctx.lineWidth = 14; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
    ctx.lineWidth = 11; ctx.strokeStyle = lin(ctx, 0, 14, 0, 62, [[0, '#9b5de5'], [1, '#c77dff']]); ctx.stroke();
    ctx.fillStyle = '#f6d9ff';
    for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.arc(2 * Math.sin(t + i + k), 18 + k * 11, 1.8, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  // tête
  ctx.beginPath(); ctx.ellipse(0, -6, 30, 36, 0, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, -10, -18, 4, 44, [[0, '#c99bff'], [1, '#5a2a9a']]); ctx.fill(); stroke(ctx, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (const [dx, dy, r] of [[-12, -22, 5], [8, -28, 3.5], [14, -12, 4]]) { ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill(); }
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * 12, 14, 8, 9, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff3a0'; ctx.fill(); stroke(ctx, 1.5);
    ctx.beginPath(); ctx.ellipse(side * 12, 15, 2.5, 6, 0, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
  }
}

const ENEMY_DRAW = {
  skiff: (c, t) => enemyShip(c, t, { w: 30, h: 50, hull: ['#9c3b2a', '#6e2418'], side: '#45150c', deck: '#c98d5a', sail: ['#4a4a55', '#2b2b33'], skull: '#f1f1f1' }),
  brig: (c, t) => enemyShip(c, t, { w: 38, h: 72, hull: ['#6d6a8a', '#46435e'], side: '#2a283a', deck: '#bfa587', sail: ['#d9d6e8', '#a7a3c0'], skull: '#2b2b33',
    cannons: [-6, 10], sails: [[0, -16, 36, 14], [0, 10, 30, 12]] }),
  corsair: (c, t) => enemyShip(c, t, { w: 42, h: 80, hull: ['#2b3f7a', '#18264f'], side: '#0d1530', deck: '#c7a57a', sail: ['#ff6b6b', '#c0392b'], skull: '#ffffff',
    cannons: [-10, 6, 20], sails: [[0, -18, 40, 15], [0, 10, 34, 13]] }),
  shark: (c, t) => shark(c, t),
  swordfish: (c, t) => shark(c, t, { body: ['#5aa9e6', '#2b5c9e'], len: 36, wid: 11, bill: true }),
  jelly: (c, t) => jelly(c, t),
  crab: (c, t) => crab(c, t),
  serpent: (c, t) => serpent(c, t),
  kraken: (c, t) => kraken(c, t),
};

// ---------- Objets ----------
export function drawCrate(ctx, x, y, t = 0, kind = 'wood') {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 2.5 + x) * 1.5);
  ctx.beginPath(); ctx.ellipse(0, 6, 16, 6, 0, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-10, 1, 20, 8, 1.5); ctx.fillStyle = '#9c6a2f'; ctx.fill(); stroke(ctx, 1.3);
  ctx.beginPath(); ctx.roundRect(-10, -11, 20, 13, 2);
  ctx.fillStyle = lin(ctx, 0, -11, 0, 2, [[0, '#e8b46c'], [1, '#c98c46']]); ctx.fill(); stroke(ctx, 1.3);
  ctx.beginPath(); ctx.moveTo(-10, -11); ctx.lineTo(10, 2); ctx.moveTo(10, -11); ctx.lineTo(-10, 2); ctx.strokeStyle = '#9c6a2f'; ctx.lineWidth = 1.6; ctx.stroke();
  // petite étiquette de couleur selon le contenu
  const tag = { gold: '#ffd43b', wood: '#a0632b', cloth: '#f8f9fa', iron: '#8d99ae' }[kind] || '#ffd43b';
  ctx.beginPath(); ctx.arc(0, -4.5, 3.4, 0, Math.PI * 2); ctx.fillStyle = tag; ctx.fill(); stroke(ctx, 1);
  ctx.restore();
}

export function drawCoin(ctx, x, y, t = 0, r = 7) {
  const sx = Math.abs(Math.cos(t * 3));
  ctx.save(); ctx.translate(x, y); ctx.scale(0.35 + 0.65 * sx, 1);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, -2, -2, 1, r, [[0, '#fff3b0'], [0.5, '#ffd43b'], [1, '#e0a800']]); ctx.fill(); stroke(ctx, 1.3);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.strokeStyle = '#c99700'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}

export function drawBullet(ctx, x, y, enemy = true) {
  ctx.beginPath(); ctx.arc(x, y, enemy ? 4.5 : 3.6, 0, Math.PI * 2);
  ctx.fillStyle = enemy ? rad(ctx, x - 1.5, y - 1.5, 0.5, 5, [[0, '#8a8a8a'], [1, '#1d1d1d']]) : rad(ctx, x - 1, y - 1, 0.5, 4, [[0, '#ffe8a3'], [1, '#e8590c']]);
  ctx.fill();
  if (enemy) { ctx.lineWidth = 1; ctx.strokeStyle = '#000'; ctx.stroke(); }
}

export function drawBarrel(ctx, x, y, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(t * 4);
  ctx.beginPath(); ctx.ellipse(0, 0, 8, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = lin(ctx, -8, 0, 8, 0, [[0, '#c98c46'], [1, '#8e5a26']]); ctx.fill(); stroke(ctx, 1.3);
  ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(8, -4); ctx.moveTo(-8, 4); ctx.lineTo(8, 4); ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -11, 2.5, 0, Math.PI * 2); ctx.fillStyle = Math.sin(t * 20) > 0 ? '#ffd43b' : '#ff6b00'; ctx.fill();
  ctx.restore();
}

export function drawSplash(ctx, x, y, age) {
  const k = Math.min(1, age / 0.5);
  ctx.save(); ctx.globalAlpha = 1 - k;
  ctx.beginPath(); ctx.ellipse(x, y, 6 + k * 16, 3 + k * 7, 0, 0, Math.PI * 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * k * 14, y + Math.sin(a) * k * 7 - k * 6, 2.2 * (1 - k) + 0.5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  }
  ctx.restore();
}

export function drawExplosion(ctx, x, y, age, size = 1) {
  const k = Math.min(1, age / 0.6);
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size); ctx.globalAlpha = 1 - k * k;
  ctx.beginPath(); ctx.arc(0, 0, 8 + k * 22, 0, Math.PI * 2);
  ctx.fillStyle = rad(ctx, 0, 0, 1, 8 + k * 22, [[0, '#fff6c2'], [0.4, '#ffb703'], [0.8, '#fb5607'], [1, 'rgba(251,86,7,0)']]); ctx.fill();
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + 0.3;
    ctx.beginPath(); ctx.arc(Math.cos(a) * (10 + k * 26), Math.sin(a) * (10 + k * 26), 3.5 * (1 - k) + 1, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? '#ffd166' : '#6c757d'; ctx.fill();
  }
  ctx.restore();
}

// ---------- Décor ----------
// Positions fixes des vaguelettes (motif qui se répète tous les 640 de hauteur)
const WAVES = [];
for (let i = 0; i < 26; i++) WAVES.push([(i * 137.5) % 340 + 10, (i * 251) % 640, 10 + (i % 3) * 3]);

export function drawSea(ctx, w, h, scrollY = 0, seaIndex = 0, t = 0) {
  const c = SEA_COLORS[seaIndex] || SEA_COLORS[0];
  ctx.fillStyle = lin(ctx, 0, 0, 0, h, [[0, c.top], [1, c.bottom]]);
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = c.wave; ctx.lineCap = 'round'; ctx.lineWidth = 2.6;
  for (const [x, y0, s] of WAVES) {
    for (let rep = 0; rep * 640 < h + 640; rep++) {
      const y = ((y0 + scrollY) % 640 + 640) % 640 + rep * 640 - 640;
      if (y < -20 || y > h + 20) continue;
      const dx = Math.sin(t * 0.8 + y0) * 3;
      ctx.beginPath(); ctx.moveTo(x + dx, y); ctx.quadraticCurveTo(x + dx + s / 2, y - s * 0.45, x + dx + s, y); ctx.quadraticCurveTo(x + dx + s * 1.5, y - s * 0.45, x + dx + s * 2, y); ctx.stroke();
    }
  }
  if (seaIndex === 1) {   // brume
    ctx.fillStyle = 'rgba(230,240,245,0.10)';
    for (let i = 0; i < 4; i++) { const y = ((i * 190 + scrollY * 0.5) % (h + 200)) - 100; ctx.beginPath(); ctx.ellipse(80 + (i % 2) * 200, y, 140, 50, 0, 0, Math.PI * 2); ctx.fill(); }
  }
}

export function drawIsland(ctx, x, y, scale = 1, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.beginPath(); ctx.ellipse(0, 4, 80, 52, 0, 0, Math.PI * 2); ctx.fillStyle = SEA_COLORS[0].shallow; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 8, 62, 36, 0, 0, Math.PI * 2); ctx.fillStyle = '#e0b25e'; ctx.fill(); stroke(ctx, 1.8);
  ctx.beginPath(); ctx.ellipse(-2, 2, 58, 30, 0, 0, Math.PI * 2); ctx.fillStyle = lin(ctx, 0, -28, 0, 30, [[0, '#ffe3a3'], [1, '#f2c66d']]); ctx.fill();
  // ponton
  ctx.fillStyle = '#a0632b';
  ctx.beginPath(); ctx.roundRect(-6, 26, 12, 30, 2); ctx.fill(); stroke(ctx, 1.3);
  // cabane
  ctx.beginPath(); ctx.roundRect(14, -14, 26, 20, 3); ctx.fillStyle = '#c98c46'; ctx.fill(); stroke(ctx, 1.4);
  ctx.beginPath(); ctx.moveTo(10, -12); ctx.lineTo(27, -26); ctx.lineTo(44, -12); ctx.closePath(); ctx.fillStyle = '#e63946'; ctx.fill(); stroke(ctx, 1.4);
  // palmiers
  for (const [px, py, s] of [[-30, -2, 1], [-12, -16, 0.85]]) palm(ctx, px, py, s, t);
  ctx.restore();
}

function palm(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(3, -8, 10, -20); ctx.lineWidth = 5; ctx.strokeStyle = '#7a4a22'; ctx.lineCap = 'round'; ctx.stroke();
  const sway = Math.sin(t * 1.5) * 0.06;
  [[-40, '#2fbf71'], [20, '#23a35e'], [80, '#2fbf71'], [150, '#23a35e'], [210, '#2fbf71']].forEach(([a, c]) => {
    ctx.save(); ctx.translate(10, -20); ctx.rotate(a * Math.PI / 180 + sway); ctx.translate(12, 0);
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 5, 0, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); stroke(ctx, 1.2);
    ctx.restore();
  });
  ctx.restore();
}

export const SEA_THEME = SEA_COLORS;
