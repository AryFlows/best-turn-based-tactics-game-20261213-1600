// Unit classes and abilities: six banner-knight classes with distinct
// silhouettes, four ember-raider kinds (plus a boss), and the ability
// kit that lets them combine (push into AoE, rally before a volley...).
export const CLASSES = {
  blade:  { name: 'Blade',  role: 'Melee duelist', hp: 26, atk: 9,  def: 3, move: 4, rangeMin: 1, rangeMax: 1, hit: 90, speed: 7, color: '#2f6fd0', dark: '#1d4e96', glyph: 'B', abilities: ['shove', 'brace'] },
  lance:  { name: 'Lance',  role: 'Reach striker', hp: 24, atk: 8,  def: 3, move: 5, rangeMin: 1, rangeMax: 2, hit: 88, speed: 8, color: '#7b4fd0', dark: '#58359c', glyph: 'L', abilities: ['pierce', 'brace'] },
  archer: { name: 'Archer', role: 'Longbow',       hp: 18, atk: 8,  def: 1, move: 4, rangeMin: 2, rangeMax: 3, hit: 85, speed: 9, color: '#2e9e5b', dark: '#1f7340', glyph: 'A', abilities: ['volley', 'mark'] },
  mage:   { name: 'Mage',   role: 'Storm caller',  hp: 16, atk: 10, def: 0, move: 3, rangeMin: 1, rangeMax: 2, hit: 82, speed: 6, color: '#d04f8a', dark: '#9c3565', glyph: 'M', abilities: ['blast', 'ember'] },
  cleric: { name: 'Cleric', role: 'Banner healer', hp: 20, atk: 5,  def: 2, move: 4, rangeMin: 1, rangeMax: 2, hit: 85, speed: 5, color: '#e0a81c', dark: '#a87c10', glyph: 'C', abilities: ['mend', 'rally'] },
  scout:  { name: 'Scout',  role: 'Fast flanker',  hp: 19, atk: 7,  def: 2, move: 6, rangeMin: 1, rangeMax: 1, hit: 92, speed: 11, color: '#17a2a8', dark: '#0f7378', glyph: 'S', abilities: ['venom', 'dash'] },
  raider: { name: 'Raider', role: 'Ember axe',     hp: 20, atk: 8,  def: 2, move: 4, rangeMin: 1, rangeMax: 1, hit: 84, speed: 6, color: '#c94f38', dark: '#93382a', glyph: 'R', abilities: [] },
  slinger:{ name: 'Slinger',role: 'Ember sling',   hp: 15, atk: 7,  def: 0, move: 4, rangeMin: 2, rangeMax: 3, hit: 80, speed: 8, color: '#d97b2f', dark: '#a55a1f', glyph: 'G', abilities: [] },
  brute:  { name: 'Brute',  role: 'Ember brute',   hp: 34, atk: 11, def: 4, move: 3, rangeMin: 1, rangeMax: 1, hit: 80, speed: 4, color: '#a83232', dark: '#7a2424', glyph: 'U', abilities: [] },
  boss:   { name: 'Warlord',role: 'Ember warlord', hp: 42, atk: 12, def: 4, move: 4, rangeMin: 1, rangeMax: 2, hit: 86, speed: 7, color: '#7a1f2b', dark: '#54141d', glyph: 'W', abilities: [] },
};

export const ABILITIES = {
  shove:  { name: 'Shove',       ap: 1, cooldown: 1, target: 'enemy', range: 1, desc: 'Push enemy 1 tile + 3 dmg. Push into water/wall = +4.' },
  brace:  { name: 'Brace',       ap: 1, cooldown: 2, target: 'self',  range: 0, desc: '+4 DEF and cannot be pushed until next turn.' },
  pierce: { name: 'Pierce',      ap: 1, cooldown: 2, target: 'enemy', range: 2, desc: 'Strike ignoring cover and 2 DEF.' },
  volley: { name: 'Volley',      ap: 1, cooldown: 2, target: 'tile',  range: 3, desc: 'Rain arrows: 5 dmg to a 3x3 area.' },
  mark:   { name: 'Mark',        ap: 1, cooldown: 1, target: 'enemy', range: 3, desc: 'Marked foe takes +25% hit chance from everyone.' },
  blast:  { name: 'Storm Blast', ap: 1, cooldown: 2, target: 'tile',  range: 2, desc: 'Lightning: 7 dmg to target + neighbours.' },
  ember:  { name: 'Ember Hex',   ap: 1, cooldown: 1, target: 'enemy', range: 2, desc: 'Burn: 3 dmg now, 3 more at turn start.' },
  mend:   { name: 'Mend',        ap: 1, cooldown: 1, target: 'ally',  range: 2, desc: 'Heal an ally for 10 HP and cleanse burn/venom.' },
  rally:  { name: 'Rally',       ap: 1, cooldown: 3, target: 'self',  range: 0, desc: 'Allies within 2 tiles: +2 ATK this turn.' },
  venom:  { name: 'Venom',       ap: 1, cooldown: 2, target: 'enemy', range: 1, desc: 'Poison: 2 dmg now, 4 more at turn start.' },
  dash:   { name: 'Dash',        ap: 1, cooldown: 2, target: 'self',  range: 0, desc: 'Gain +4 movement this turn. Hit and run!' },
};

let nextId = 1;
export function makeUnit(classId, side, x, y, name) {
  const c = CLASSES[classId];
  return {
    id: nextId++, classId, side, x, y, name: name || c.name,
    hp: c.hp, maxHp: c.hp, ap: 2, maxAp: 2,
    cooldowns: {}, status: {}, moved: false, acted: false,
    flash: 0, intent: null, alive: true,
  };
}

export function classOf(unit) {
  return CLASSES[unit.classId];
}

export function effectiveAtk(unit) {
  return classOf(unit).atk + (unit.status.rally ? 2 : 0);
}

export function effectiveDef(unit) {
  return classOf(unit).def + (unit.status.brace ? 4 : 0);
}

export function effectiveMove(unit) {
  return classOf(unit).move + (unit.status.dash ? 4 : 0);
}

export function abilityReady(unit, abilityId) {
  return !(unit.cooldowns[abilityId] > 0) && unit.ap >= ABILITIES[abilityId].ap;
}
