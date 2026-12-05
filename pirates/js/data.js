// Tous les réglages chiffrés du jeu. (Valeurs réglées par outils/equilibrage.mjs)

export const SAVE_VERSION = 1;
export const RESOURCES = ['gold', 'wood', 'cloth', 'iron'];
export const RES_ICON = { gold: '🪙', wood: '🪵', cloth: '🧵', iron: '⚙️' };
export const RES_NAME = { gold: 'Or', wood: 'Bois', cloth: 'Toile', iron: 'Fer' };

// ---- Le bateau ----
export const PARTS = ['hull', 'cannons', 'sails', 'hold'];
export const PART_NAME = { hull: 'Coque', cannons: 'Canons', sails: 'Voiles', hold: 'Cale' };
export const PART_MATERIAL = { hull: 'wood', cannons: 'iron', sails: 'cloth', hold: 'mix' };

// Effet de chaque niveau de partie
export const PART_FX = {
  hpGrowth: 1.09,        // coque : PV × 1,09 par niveau
  dmgGrowth: 1.09,       // canons : dégâts × 1,09 par niveau
  speedPerLevel: 0.02,   // voiles : +2 % de vitesse par niveau
  idlePerSails: 0.04,    // voiles : +4 % de gains tranquilles par niveau
};

// Coût d'une amélioration : base × croissance^niveau
export const PART_COST = { gold: 24, material: 12, mixMaterial: 5, growth: 1.28 };

export const SHIPS = [
  { id: 'raft',  name: 'Radeau', maxPartLevel: 10, crewSlots: 1, powerSlots: 1, power: 'broadside',
    baseHp: 100, baseDmg: 10, fireRate: 1.5, evolveCost: null },
  { id: 'boat',  name: 'Barque', maxPartLevel: 20, crewSlots: 2, powerSlots: 2, power: 'repair',
    baseHp: 160, baseDmg: 16, fireRate: 1.8, evolveCost: { gold: 2000, wood: 500, cloth: 500, iron: 500 } },
  { id: 'sloop', name: 'Sloop',  maxPartLevel: 30, crewSlots: 3, powerSlots: 2, power: 'barrel',
    baseHp: 260, baseDmg: 26, fireRate: 2.2, evolveCost: { gold: 30000, wood: 8000, cloth: 8000, iron: 8000 } },
];

export const BASE_SPEED = 120;   // unités / seconde (le monde fait 360 de large)
export const BASE_RANGE = 230;
export const BASE_MAGNET = 20;

export const POWERS = {
  broadside: { name: 'Bordée', icon: '💥', cooldown: 8, dmgMult: 6, width: 140 },
  repair:    { name: 'Réparation', icon: '🔧', cooldown: 14, healPct: 0.35 },
  barrel:    { name: 'Tonneau explosif', icon: '🛢️', cooldown: 10, dmgMult: 10, radius: 91 },
};

// ---- Les mers et les ennemis ----
export const SEAS = [
  { id: 'lagoon', name: 'Lagon turquoise', enemies: ['skiff', 'shark'], boss: 'crab',
    idleBase: { gold: 0.04, wood: 0.013, cloth: 0.013, iron: 0.013 } },
  { id: 'mist',   name: 'Mer des brumes', enemies: ['brig', 'jelly'], boss: 'serpent',
    idleBase: { gold: 0.15, wood: 0.05, cloth: 0.05, iron: 0.05 } },
  { id: 'abyss',  name: 'Abysses', enemies: ['corsair', 'swordfish'], boss: 'kraken',
    idleBase: { gold: 0.6, wood: 0.2, cloth: 0.2, iron: 0.2 } },
];

// hp et damage sont des multiplicateurs de la force du niveau (voir sim.js)
export const ENEMIES = {
  skiff:     { name: 'Chaloupe pirate', kind: 'ship',   hp: 1.0, damage: 1.0, speed: 45, behavior: 'shoot', loot: 1.0, radius: 23 },
  shark:     { name: 'Requin',          kind: 'animal', hp: 0.7, damage: 1.3, speed: 70, behavior: 'charge', loot: 0.8, radius: 21 },
  crab:      { name: 'Crabe géant',     kind: 'boss',   hp: 16,  damage: 1.3, speed: 30, behavior: 'boss', loot: 10, radius: 60 },
  brig:      { name: 'Brick ennemi',    kind: 'ship',   hp: 1.4, damage: 1.5, speed: 40, behavior: 'shoot', loot: 1.2, radius: 29 },
  jelly:     { name: 'Méduse',          kind: 'animal', hp: 0.6, damage: 1.6, speed: 30, behavior: 'drift', loot: 0.8, radius: 20 },
  serpent:   { name: 'Serpent de mer',  kind: 'boss',   hp: 14,  damage: 1.2, speed: 35, behavior: 'boss', loot: 12, radius: 65 },
  corsair:   { name: 'Corsaire',        kind: 'ship',   hp: 1.6, damage: 1.5, speed: 45, behavior: 'shoot', loot: 1.3, radius: 29 },
  swordfish: { name: 'Espadon',         kind: 'animal', hp: 0.7, damage: 1.7, speed: 95, behavior: 'charge', loot: 0.9, radius: 20 },
  kraken:    { name: 'Kraken',          kind: 'boss',   hp: 13,  damage: 1.0, speed: 25, behavior: 'boss', loot: 15, radius: 75 },
};

// Puissance recommandée du niveau i : base × croissance^i
export const LEVEL_POWER = { base: 280, growth: 1.17 };
export const LEVEL_LOOT = { gold: 6, material: 2, growth: 1.14 };  // butin par ennemi (×loot)
export const REPLAY_LOOT_MULT = 0.3;

// ---- Hors ligne ----
export const OFFLINE = { baseHours: 8, hoursPerHoldLevel: 0.5 };

// ---- Équipage ----
export const RARITIES = [
  { id: 'common',    name: 'Commun',     weight: 60, bonus: 0.05, color: '#9aa5b1' },
  { id: 'rare',      name: 'Rare',       weight: 28, bonus: 0.10, color: '#3a86ff' },
  { id: 'epic',      name: 'Épique',     weight: 10, bonus: 0.18, color: '#9b5de5' },
  { id: 'legendary', name: 'Légendaire', weight: 2,  bonus: 0.30, color: '#f4b740' },
];
export const JOBS = {
  gunner:        { name: 'Canonnier',       stat: 'damage',   desc: 'dégâts des canons', color: '#e63946' },
  carpenter:     { name: 'Charpentier',     stat: 'hp',       desc: 'points de vie',     color: '#8d5a2b' },
  topman:        { name: 'Gabier',          stat: 'speed',    desc: 'vitesse',           color: '#2ec4b6' },
  quartermaster: { name: 'Quartier-maître', stat: 'lootMult', desc: 'butin',             color: '#f4b740' },
  lookout:       { name: 'Vigie',           stat: 'range',    desc: 'portée et caisses', color: '#3a86ff' },
};
export const PIRATES = [
  { id: 'boulet',    name: 'Gaston Boulet',       job: 'gunner',        rarity: 'common' },
  { id: 'meche',     name: 'Lulu la Mèche',       job: 'gunner',        rarity: 'rare' },
  { id: 'tonnerre',  name: 'Baron Tonnerre',      job: 'gunner',        rarity: 'epic' },
  { id: 'poudre',    name: 'Madame Poudre',       job: 'gunner',        rarity: 'legendary' },
  { id: 'clou',      name: 'Pépin Clou',          job: 'carpenter',     rarity: 'common' },
  { id: 'rabot',     name: 'Gégé Rabot',          job: 'carpenter',     rarity: 'rare' },
  { id: 'chene',     name: 'Mère Chêne',          job: 'carpenter',     rarity: 'epic' },
  { id: 'marteau',   name: 'Grand Marteau',       job: 'carpenter',     rarity: 'legendary' },
  { id: 'mousse',    name: 'Petit Mousse',        job: 'topman',        rarity: 'common' },
  { id: 'corde',     name: 'Zaza Corde-Raide',    job: 'topman',        rarity: 'rare' },
  { id: 'alize',     name: 'Capitaine Alizé',     job: 'topman',        rarity: 'epic' },
  { id: 'tempete',   name: 'Rose Tempête',        job: 'topman',        rarity: 'legendary' },
  { id: 'sou',       name: 'Bébert Sou-Troué',    job: 'quartermaster', rarity: 'common' },
  { id: 'ecus',      name: 'Tante Écus',          job: 'quartermaster', rarity: 'rare' },
  { id: 'doublon',   name: 'Sir Doublon',         job: 'quartermaster', rarity: 'epic' },
  { id: 'tresor',    name: 'Barbe-d\'Or',         job: 'quartermaster', rarity: 'legendary' },
  { id: 'oeil',      name: 'Œil-de-Moule',        job: 'lookout',       rarity: 'common' },
  { id: 'lorgnette', name: 'Mimi Lorgnette',      job: 'lookout',       rarity: 'rare' },
  { id: 'faucon',    name: 'Jacquot Faucon',      job: 'lookout',       rarity: 'epic' },
  { id: 'horizon',   name: 'La Dame d\'Horizon',  job: 'lookout',       rarity: 'legendary' },
];
export const TAVERN = { baseGold: 200, growth: 1.15 };   // le prix monte à chaque recrutement
export const MAX_STARS = 5;
export const STAR_BONUS = 0.2;
export const PRISONER = { chance: 0.08 };   // par navire ennemi coulé en niveau (au plus 1 par niveau)

// ---- Niveaux ----
// Un niveau de puissance P est réglé sur un « bateau de référence » : PV/DPS = hpDpsRatio.
// PV d'un ennemi (×ENEMIES.hp) = hpPerDps × DPS de référence ; dégâts (×ENEMIES.damage) = dmgPerHp × PV de référence.
export const LEVEL_SCALE = {
  hpDpsRatio: 6.67, hpPerDps: 3.0, dmgPerHp: 0.16,
  scroll: 60, drawScale: 1.3, enemyBulletSpeed: 170, bossBulletMult: 1.5, shotSpeed: 460, refFireRate: 1.5,
};
export const LEVEL_SPAWN = {
  baseCount: 12, perLevel: 1, intervalMin: 3.4, intervalRand: 1.8, pairChance: 0.25,
  bossMinions: 6, bossMinionGap: 3, crateBase: 4,
};
