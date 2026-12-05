// Menus par-dessus l'océan : HUD, Chantier, Équipage / Taverne, fenêtres.
import {
  SHIPS, PARTS, PART_NAME, POWERS, SEAS, ENEMIES, RESOURCES, RES_ICON, RES_NAME, JOBS, MAX_STARS,
} from './data.js?v=20261205195333';
import {
  shipStats, partCost, upgradePart, canEvolve, evolve, equipPower, unlockedPowers, levelSea, isBossLevel, idleRate, canPay,
} from './engine.js?v=20261205195333';
import { recruit, assignCrew, pirateDef, rarityDef, pirateBonus, tavernCost, nextRng } from './crew.js?v=20261205195333';
import { drawPirate, drawShip } from './art.js?v=20261205195333';

export function fmt(n) {
  n = Math.floor(n + 1e-9);
  if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',') + ' G';
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M';
  if (n >= 1e4) return Math.floor(n / 1000) + ' k';
  return String(n);
}
function duration(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h && m) return `${h} h ${m} min`;
  if (h) return `${h} h`;
  return `${Math.max(1, m)} min`;
}
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const costHtml = (cost, state) => RESOURCES.filter(k => cost[k]).map(k =>
  `<span class="cost ${state.res[k] >= cost[k] ? '' : 'missing'}">${RES_ICON[k]} ${fmt(cost[k])}</span>`).join('');
const pct = (x) => '+' + Math.round(x * 100) + ' %';

function pirateCanvas(job, size = 44) {
  const c = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = c.height = size * dpr; c.style.width = c.style.height = size + 'px';
  const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
  drawPirate(ctx, job, size / 2, size / 2 + 2, size / 26);
  return c;
}

export function createUI(root, getState, actions, sea) {
  let panel = null;          // 'shipyard' | 'crew' | null
  let selectedSlot = 0;
  root.innerHTML = '';

  // ---------- HUD ----------
  const top = el('div', 'hud-top');
  const resBar = el('div', 'res-bar');
  const resEls = {};
  for (const k of RESOURCES) {
    const chip = el('div', 'res-chip', `<span class="ico">${RES_ICON[k]}</span><b>0</b>`);
    chip.title = RES_NAME[k];
    resEls[k] = chip.querySelector('b');
    resBar.append(chip);
  }
  const title = el('button', 'sea-title');
  top.append(resBar, title);

  const bottom = el('div', 'hud-bottom');
  const launch = el('button', 'btn-launch');
  const tabs = el('div', 'tabs');
  const tabShip = el('button', 'tab', '⚓ Chantier');
  const tabCrew = el('button', 'tab', '🏴‍☠️ Équipage');
  tabs.append(tabShip, tabCrew);
  bottom.append(launch, tabs);

  const sheet = el('div', 'sheet hidden');
  const modalLayer = el('div', 'modal-layer hidden');
  root.append(top, bottom, sheet, modalLayer);

  launch.onclick = () => { panel = null; actions.startLevel(Math.min(getState().progress.cleared, 29)); };
  tabShip.onclick = () => togglePanel('shipyard');
  tabCrew.onclick = () => togglePanel('crew');

  function togglePanel(name) { panel = panel === name ? null : name; render(); }
  function closePanel() { panel = null; render(); }

  function renderResources() {
    const s = getState();
    for (const k of RESOURCES) resEls[k].textContent = fmt(s.res[k]);
    if (panel) refreshAffordability();
  }

  function render() {
    const s = getState();
    const inLevel = sea && sea.isInLevel();
    renderResources();
    const next = Math.min(s.progress.cleared, 29);
    const seaIdx = levelSea(next);
    title.textContent = s.progress.cleared >= 30 ? `${SEAS[2].name} · terminée !` : `Mer ${seaIdx + 1} · Niveau ${next % 10 + 1}`;
    title.classList.toggle('hidden', inLevel);
    bottom.classList.toggle('hidden', inLevel);
    if (isBossLevel(next) && s.progress.cleared < 30) { launch.innerHTML = `☠️ BOSS : ${ENEMIES[SEAS[seaIdx].boss].name}`; launch.classList.add('boss'); }
    else { launch.innerHTML = s.progress.cleared >= 30 ? '🔁 Rejouer le dernier niveau' : `⚔️ Lancer le niveau ${next % 10 + 1}`; launch.classList.remove('boss'); }
    tabShip.classList.toggle('active', panel === 'shipyard');
    tabCrew.classList.toggle('active', panel === 'crew');
    if (!panel || inLevel) { sheet.classList.add('hidden'); sheet.innerHTML = ''; return; }
    sheet.classList.remove('hidden');
    const keep = sheet.scrollTop;
    if (panel === 'shipyard') renderShipyard(s); else renderCrew(s);
    sheet.scrollTop = keep;
  }

  // Grise les boutons qu'on ne peut pas payer, sans tout redessiner
  function refreshAffordability() {
    const s = getState();
    sheet.querySelectorAll('[data-part]').forEach(b => {
      const c = partCost(s, b.dataset.part);
      b.disabled = !c || !canPay(s, c);
    });
    const ev = sheet.querySelector('[data-evolve]');
    if (ev) ev.disabled = !canEvolve(s).ok;
    const rc = sheet.querySelector('[data-recruit]');
    if (rc) rc.disabled = !canPay(s, tavernCost(s));
  }

  // ---------- Chantier ----------
  function renderShipyard(s) {
    const ship = SHIPS[s.ship.model], st = shipStats(s), next = SHIPS[s.ship.model + 1];
    const rate = idleRate(s);
    sheet.innerHTML = `
      <div class="sheet-head"><h2>⚓ Chantier</h2><button class="close">✕</button></div>
      <div class="ship-card"><canvas class="ship-pic"></canvas>
        <div><h3>${ship.name}</h3><div class="power">Puissance <b>${fmt(st.power)}</b></div>
        <div class="small">Mode tranquille : ${fmt(rate.gold * 3600)} 🪙 / heure · stockage ${Math.round(st.holdHours * 10) / 10} h</div></div></div>
      <div class="parts"></div>
      <div class="evolve"></div>
      <h3 class="sub">Pouvoirs en niveau</h3>
      <div class="powers"></div>`;
    sheet.querySelector('.close').onclick = closePanel;
    const pic = sheet.querySelector('.ship-pic');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    pic.width = 70 * dpr; pic.height = 96 * dpr; pic.style.width = '70px'; pic.style.height = '96px';
    const pctx = pic.getContext('2d'); pctx.scale(dpr, dpr);
    const jobs = s.crew.aboard.map(id => (id ? pirateDef(id).job : null));
    drawShip(pctx, ship.id, 35, 44, ship.id === 'sloop' ? 0.72 : ship.id === 'boat' ? 0.95 : 1.3, 0.5, jobs);

    const effect = {
      hull: () => `Points de vie ${fmt(st.hp)}`,
      cannons: () => `Dégâts ${fmt(st.damage)}`,
      sails: () => `Vitesse ${Math.round(st.speed)} · gains tranquilles`,
      hold: () => `Stockage hors ligne ${Math.round(st.holdHours * 10) / 10} h`,
    };
    const icons = { hull: '🛡️', cannons: '💣', sails: '⛵', hold: '📦' };
    const parts = sheet.querySelector('.parts');
    for (const p of PARTS) {
      const lvl = s.ship.parts[p], cost = partCost(s, p);
      const row = el('div', 'part-row', `
        <div class="part-ico">${icons[p]}</div>
        <div class="part-info"><b>${PART_NAME[p]}</b> <span class="lvl">niv ${lvl}/${ship.maxPartLevel}</span>
          <div class="small">${effect[p]()}</div>
          <div class="costs">${cost ? costHtml(cost, s) : '<span class="small">Maximum pour ce bateau</span>'}</div></div>`);
      const btn = el('button', 'btn-up', cost ? 'Améliorer' : 'Max');
      btn.dataset.part = p;
      btn.disabled = !cost || !canPay(s, cost);
      btn.onclick = () => { if (upgradePart(getState(), p).ok) actions.changed(); };
      row.append(btn);
      parts.append(row);
    }

    const evo = sheet.querySelector('.evolve');
    if (next) {
      const maxed = PARTS.filter(p => s.ship.parts[p] >= ship.maxPartLevel).length;
      evo.innerHTML = `<div class="evo-card"><div><b>Transformer en ${next.name}</b>
        <div class="small">Parties au maximum : ${maxed}/4 · +1 place d'équipage · pouvoir ${POWERS[next.power].icon} ${POWERS[next.power].name}</div>
        <div class="costs">${costHtml(next.evolveCost, s)}</div></div></div>`;
      const b = el('button', 'btn-evo', '✨ Transformer');
      b.dataset.evolve = '1';
      b.disabled = !canEvolve(s).ok;
      b.onclick = () => {
        const g = getState();
        if (!evolve(g).ok) return;
        actions.changed();
        const sh = SHIPS[g.ship.model];
        showModal(`<h2>✨ Nouveau bateau !</h2><p>Ton bateau devient ${sh.id === 'boat' ? 'une' : 'un'} <b>${sh.name}</b>.</p>
          <p>+1 place d'équipage<br>Nouveau pouvoir : ${POWERS[sh.power].icon} <b>${POWERS[sh.power].name}</b></p>`, 'Super !');
      };
      evo.querySelector('.evo-card').append(b);
    } else {
      evo.innerHTML = `<div class="evo-card"><div class="small">Le ${ship.name} est le plus grand bateau pour l'instant. La suite arrive bientôt !</div></div>`;
    }

    const pw = sheet.querySelector('.powers');
    const unlocked = unlockedPowers(s);
    s.powers.forEach((cur, slot) => {
      const row = el('div', 'power-row', `<span class="small">Emplacement ${slot + 1}</span>`);
      for (const id of unlocked) {
        const chip = el('button', 'power-chip' + (cur === id ? ' on' : ''), `${POWERS[id].icon} ${POWERS[id].name}`);
        chip.onclick = () => {
          const g = getState();
          const other = g.powers.indexOf(id);
          if (other === slot) return;
          if (other >= 0) { const mine = g.powers[slot]; g.powers[slot] = null; equipPower(g, other, mine); }   // échange
          equipPower(g, slot, id);
          actions.changed();
        };
        row.append(chip);
      }
      pw.append(row);
    });
  }

  // ---------- Équipage ----------
  function renderCrew(s) {
    if (selectedSlot >= s.crew.aboard.length) selectedSlot = 0;
    sheet.innerHTML = `
      <div class="sheet-head"><h2>🏴‍☠️ Équipage</h2><button class="close">✕</button></div>
      <p class="small hint">Touche une place, puis un pirate pour le mettre à bord.</p>
      <div class="slots"></div>
      <div class="tavern"><div><b>🍺 Taverne de l'île</b><div class="small">Un pirate au hasard. Un pirate en double gagne une étoile ★.</div>
        <div class="costs">${costHtml(tavernCost(s), s)}</div></div></div>
      <h3 class="sub">Tes pirates (${s.crew.roster.length})</h3>
      <div class="roster"></div>`;
    sheet.querySelector('.close').onclick = closePanel;
    const slots = sheet.querySelector('.slots');
    s.crew.aboard.forEach((id, i) => {
      const box = el('button', 'slot' + (i === selectedSlot ? ' sel' : ''));
      if (id) {
        const d = pirateDef(id);
        box.append(pirateCanvas(d.job, 40));
        box.append(el('span', 'slot-name', d.name));
      } else box.append(el('span', 'slot-empty', 'Place libre'));
      box.onclick = () => { selectedSlot = i; render(); };
      slots.append(box);
    });
    const rec = el('button', 'btn-recruit', 'Recruter');
    rec.dataset.recruit = '1';
    rec.disabled = !canPay(s, tavernCost(s));
    rec.onclick = () => {
      const g = getState();
      const r = recruit(g, nextRng(g));
      if (!r.ok) return;
      // une place libre ? le nouveau pirate monte à bord
      const free = g.crew.aboard.indexOf(null);
      if (free >= 0 && !g.crew.aboard.includes(r.pirate.id)) assignCrew(g, free, r.pirate.id);
      actions.changed();
      showReveal(r);
    };
    sheet.querySelector('.tavern').append(rec);

    const roster = sheet.querySelector('.roster');
    const order = { legendary: 0, epic: 1, rare: 2, common: 3 };
    const list = s.crew.roster.slice().sort((a, b) => order[pirateDef(a.id).rarity] - order[pirateDef(b.id).rarity] || pirateBonus(b) - pirateBonus(a));
    if (!list.length) roster.append(el('p', 'small', 'Pas encore de pirate : recrute ton premier matelot à la taverne !'));
    for (const e of list) {
      const d = pirateDef(e.id), r = rarityDef(d.rarity), job = JOBS[d.job];
      const aboardAt = s.crew.aboard.indexOf(e.id);
      const card = el('button', 'pirate-card' + (aboardAt >= 0 ? ' aboard' : ''));
      card.style.borderColor = r.color;
      card.append(pirateCanvas(d.job, 40));
      card.append(el('div', 'pc-info', `<b>${d.name}</b>
        <div class="small"><span style="color:${r.color};font-weight:800">${r.name}</span> · ${job.name}</div>
        <div class="small">${'★'.repeat(e.stars)}${'☆'.repeat(MAX_STARS - e.stars)} · ${pct(pirateBonus(e))} ${job.desc}</div>`));
      if (aboardAt >= 0) card.append(el('span', 'badge', 'À bord'));
      card.onclick = () => {
        const g = getState();
        if (g.crew.aboard[selectedSlot] === e.id) assignCrew(g, selectedSlot, null);
        else {
          const was = g.crew.aboard.indexOf(e.id);
          if (was >= 0) assignCrew(g, was, null);
          assignCrew(g, selectedSlot, e.id);
        }
        actions.changed();
      };
      roster.append(card);
    }
  }

  // ---------- Fenêtres ----------
  function showModal(html, button = 'OK', onClose) {
    modalLayer.innerHTML = '';
    modalLayer.classList.remove('hidden');
    const box = el('div', 'modal', html);
    const ok = el('button', 'btn-ok', button);
    ok.onclick = () => { modalLayer.classList.add('hidden'); modalLayer.innerHTML = ''; onClose && onClose(); };
    box.append(ok);
    modalLayer.append(box);
    return box;
  }

  function gainsHtml(g) {
    return '<div class="gains">' + RESOURCES.filter(k => g[k] >= 1).map(k => `<div>${RES_ICON[k]} <b>+${fmt(g[k])}</b> ${RES_NAME[k]}</div>`).join('') + '</div>';
  }

  function showAbsence(off) {
    showModal(`<h2>🌙 Pendant ton absence…</h2><p>Ton équipage a navigué <b>${duration(off.seconds)}</b> et a ramené :</p>${gainsHtml(off.gains)}`, 'Récupérer');
  }

  function showLevelEnd(result, credited, newPirate, firstClear) {
    const boss = isBossLevel(result.index);
    let head;
    if (result.outcome === 'win') head = boss ? `<h2>🏆 ${ENEMIES[SEAS[levelSea(result.index)].boss].name} vaincu !</h2>` : '<h2>🏆 Victoire !</h2>';
    else if (result.outcome === 'lose') head = '<h2>💦 Ton bateau a coulé…</h2><p class="small">Pas grave : tu gardes tout le butin ramassé. Améliore ton bateau et retente !</p>';
    else head = '<h2>⏸️ Niveau interrompu</h2><p class="small">Tu gardes le butin ramassé.</p>';
    let html = head + (Object.values(credited).some(v => v >= 1) ? '<p>Butin :</p>' + gainsHtml(credited) : '<p class="small">Pas de butin cette fois.</p>');
    if (result.outcome === 'win' && !firstClear) html += '<p class="small">Niveau déjà battu : butin réduit.</p>';
    if (newPirate) html += `<p class="prisoner">🔓 Prisonnier libéré : <b>${newPirate.name}</b> (${JOBS[newPirate.job].name}) rejoint ton équipage !</p>`;
    const box = showModal(html, 'Continuer', () => {
      if (firstClear && result.index === 29) {
        showModal('<h2>🗺️ Suite au prochain épisode !</h2><p>Tu as vaincu le Kraken et traversé les trois mers. De nouvelles mers et de nouveaux bateaux arrivent bientôt.</p><p class="small">Ton équipage continue de naviguer en attendant.</p>', 'À l\'abordage !');
      } else if (firstClear && boss) {
        showModal(`<h2>🌊 Nouvelle mer !</h2><p>Cap sur la <b>${SEAS[levelSea(result.index + 1)].name}</b>. Les ennemis sont plus forts, mais le butin aussi.</p>`, 'En avant !');
      }
    });
    if (result.outcome === 'win') box.classList.add('win');
    render();
  }

  function showReveal(r) {
    const d = r.pirate, rar = rarityDef(d.rarity);
    const box = showModal(`<div class="reveal" style="--rc:${rar.color}"><div class="rays"></div></div>
      <h2 style="color:${rar.color}">${rar.name} !</h2><p><b>${d.name}</b><br>${JOBS[d.job].name} · ${JOBS[d.job].desc}</p>
      ${r.duplicate ? (r.refund ? `<p class="small">Déjà au maximum d'étoiles : tu récupères ${fmt(r.refund)} 🪙.</p>` : '<p class="small">Déjà dans ton équipage : +1 étoile ★ !</p>') : '<p class="small">Nouveau pirate !</p>'}`, 'Génial !');
    box.querySelector('.reveal').append(pirateCanvas(d.job, 90));
    box.classList.add('reveal-box');
  }

  function showStats(html) { showModal(html, 'Fermer').classList.add('stats-box'); }

  return { render, renderResources, showAbsence, showLevelEnd, showModal, showStats, titleEl: title };
}
