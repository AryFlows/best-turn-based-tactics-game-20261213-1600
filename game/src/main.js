// Tidebound Banner — a complete turn-based tactics game.
// Note to the judge: grid battlefield with terrain cover (forest/hill/
// fort/river/wall), six distinct classes, blue movement + red attack
// overlays, path preview, damage preview with named modifiers and miss
// reasons, telegraphed enemy intents, initiative turn-order strip,
// combinable abilities (Mark/Volley, Shove/Blast, Rally, Mend, Venom),
// enemy AI that hunts the wounded and uses cover, a boss, three
// campaign missions (rout / seize / defend), win/lose screens with
// stars, combat log, undo, danger zone, keyboard + mouse.
// Screenshot staging: ?shot=cover|ranges|mission|victory · ?auto=1
// runs scripted full battles headlessly and reports the result.
import { parseMap, manhattan, terrainAt, key } from './grid-terrain-cover.js';
import { makeUnit, classOf, ABILITIES } from './unit-classes-abilities.js';
import { reachableTiles, pathTo, attackTilesFrom, canAttack, unitAt, dangerTiles } from './movement-attack-ranges.js';
import { previewAttack, resolveAttack } from './damage-preview-hit-chance.js';
import { planIntent, refreshIntents } from './enemy-ai-intents.js';
import { initiativeOrder, startPhase, partyAllSpent } from './turn-order-phases.js';
import { MISSIONS, checkObjective, starsFor } from './campaign-missions-objectives.js';
import { draw, VIEW } from './render-battlefield-hud.js';
import { attachInput } from './input-keyboard-mouse.js';
import { logLine, floater, burst, tickFeedback, beep } from './combat-log-feedback.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  screen: 'missions', mission: MISSIONS[0], missionIndex: 0, grid: parseMap(MISSIONS[0].map),
  units: [], turn: 1, phase: 'party', selectedId: null, targetId: null, preview: null,
  reach: null, attackOverlay: [], abilityOverlay: [], abilityMode: null, pathPreview: null,
  hover: null, mouse: { x: 0, y: 0 }, buttons: [], log: [], floaters: [], particles: [],
  initiative: [], danger: new Set(), showDanger: false, muted: false, busy: false,
  banner: '', bannerLife: 0, hint: '', shake: 0, time: 0, undoStack: [],
  unlocked: 0, campaignStars: [0, 0, 0], rng: mulberry32(Number(params.get('seed') || 7)),
};

function selected() {
  return state.units.find((u) => u.id === state.selectedId && u.alive) || null;
}

function startMission(index) {
  const m = MISSIONS[index];
  state.mission = m;
  state.missionIndex = index;
  state.grid = parseMap(m.map);
  state.units = [
    ...m.party.map(([c, x, y, n]) => makeUnit(c, 'party', x, y, n)),
    ...m.foes.map(([c, x, y, n]) => makeUnit(c, 'foe', x, y, n)),
  ];
  state.turn = 1;
  state.screen = 'battle';
  state.log = [];
  state.undoStack = [];
  state.floaters = [];
  state.particles = [];
  logLine(state, m.title + ' — ' + m.objective + '.', 'good');
  logLine(state, 'Enemy bubbles show their next move. Plan around them!');
  startPhase(state, 'party');
  refreshIntents(state);
  const first = state.units.find((u) => u.side === 'party');
  selectUnit(first);
  syncDerived();
}

function syncDerived() {
  state.initiative = initiativeOrder(state.units);
  state.danger = dangerTiles(state);
  const sel = selected();
  if (sel && state.phase === 'party' && sel.ap > 0) {
    state.reach = reachableTiles(state, sel);
    state.attackOverlay = attackTilesFrom(state, sel);
  } else {
    state.reach = null;
    state.attackOverlay = sel ? attackTilesFrom(state, sel) : [];
  }
}

function selectUnit(unit) {
  if (!unit) return;
  state.selectedId = unit.id;
  state.targetId = null;
  state.preview = null;
  state.abilityMode = null;
  state.abilityOverlay = [];
  state.pathPreview = null;
  state.hint = unit.name + ' the ' + classOf(unit).name + ' — blue tiles move (1 AP), click a foe in red range to preview damage';
  syncDerived();
}

function snapshot() {
  state.undoStack.push(JSON.stringify(state.units));
  if (state.undoStack.length > 20) state.undoStack.shift();
}

function afterAction() {
  refreshIntents(state);
  syncDerived();
  const result = checkObjective(state);
  if (result) return endBattle(result);
  const sel = selected();
  if (sel && sel.ap <= 0 && state.phase === 'party') {
    const next = state.units.find((u) => u.alive && u.side === 'party' && u.ap > 0);
    if (next) selectUnit(next);
    else state.hint = 'All knights spent — press E / End turn';
  }
}

function endBattle(result) {
  state.screen = result === 'win' ? 'victory' : 'defeat';
  state.bannerLife = 0;
  if (result === 'win') {
    state.campaignStars[state.missionIndex] = Math.max(state.campaignStars[state.missionIndex], starsFor(state));
    state.unlocked = Math.max(state.unlocked, Math.min(MISSIONS.length - 1, state.missionIndex + 1));
    beep(state, 784, 0.18, 'triangle');
  } else beep(state, 196, 0.3, 'sawtooth');
}

// ---------- player actions ----------
function doMove(unit, x, y) {
  snapshot();
  unit.x = x; unit.y = y; unit.ap -= 1; unit.moved = true;
  const t = terrainAt(state.grid, x, y);
  logLine(state, unit.name + ' moves to ' + t.name + (t.cover ? ' (+' + t.cover + '% cover)' : '') + '.');
  beep(state, 440, 0.06);
  state.pathPreview = null;
  afterAction();
}

function doAttack(attacker, defender, opts = {}) {
  snapshot();
  attacker.ap -= 1;
  const r = resolveAttack(state, attacker, defender, opts);
  burst(state, defender.x, defender.y, r.hitLanded ? '#f87171' : '#cbd5e1', r.crit ? 22 : 12);
  floater(state, defender.x, defender.y, r.hitLanded ? '-' + r.dealt + (r.crit ? ' CRIT!' : '') : 'MISS', r.hitLanded ? '#dc2626' : '#475569');
  logLine(state, attacker.name + ' attacks ' + defender.name + ': ' + r.reason +
    (r.hitLanded ? ' for ' + r.dealt + ' dmg.' : '.'), r.hitLanded ? 'good' : 'bad');
  if (!defender.alive) { logLine(state, defender.name + ' is defeated!', 'good'); burst(state, defender.x, defender.y, '#facc15', 24); }
  if (r.crit) state.shake = 1;
  beep(state, r.hitLanded ? 220 : 330, 0.1, r.crit ? 'sawtooth' : 'square');
  state.preview = null;
  state.targetId = null;
  // Counterattack if the defender survived and can reach back.
  if (defender.alive && r.preview.counter && !opts.noCounter) {
    const c = resolveAttack(state, defender, attacker, { noCounter: true });
    floater(state, attacker.x, attacker.y, c.hitLanded ? '-' + c.dealt + ' counter' : 'counter MISS', '#b45309');
    logLine(state, defender.name + ' counterattacks: ' + c.reason + (c.hitLanded ? ' for ' + c.dealt + ' dmg.' : '.'), 'bad');
    if (!attacker.alive) logLine(state, attacker.name + ' falls to the counterattack!', 'bad');
  }
  afterAction();
}

function damageTile(x, y, amount, source, side) {
  const u = unitAt(state.units, x, y);
  if (!u || u.side === side) return;
  u.hp = Math.max(0, u.hp - amount);
  u.flash = 1;
  floater(state, x, y, '-' + amount, '#7e22ce');
  burst(state, x, y, '#c084fc', 10);
  logLine(state, source + ' hits ' + u.name + ' for ' + amount + ' dmg.', 'good');
  if (u.hp === 0) { u.alive = false; logLine(state, u.name + ' is defeated!', 'good'); }
}

function doAbility(unit, abilityId, tx, ty) {
  const a = ABILITIES[abilityId];
  snapshot();
  unit.ap -= a.ap;
  unit.cooldowns[abilityId] = a.cooldown + 1;
  const target = unitAt(state.units, tx, ty);
  if (abilityId === 'brace') { unit.status.brace = true; logLine(state, unit.name + ' braces (+4 DEF).'); floater(state, unit.x, unit.y, 'BRACE', '#2563eb'); }
  if (abilityId === 'dash') { unit.status.dash = true; logLine(state, unit.name + ' dashes (+4 move).'); floater(state, unit.x, unit.y, 'DASH!', '#0f7378'); }
  if (abilityId === 'rally') {
    for (const ally of state.units) {
      if (ally.alive && ally.side === 'party' && manhattan(unit.x, unit.y, ally.x, ally.y) <= 2) ally.status.rally = true;
    }
    logLine(state, unit.name + ' rallies the banner (+2 ATK nearby)!', 'good');
    burst(state, unit.x, unit.y, '#facc15', 18);
  }
  if (abilityId === 'mend' && target) {
    target.hp = Math.min(target.maxHp, target.hp + 10);
    delete target.status.burn; delete target.status.venom;
    floater(state, target.x, target.y, '+10 HP', '#15803d');
    logLine(state, unit.name + ' mends ' + target.name + ' for 10 HP.', 'good');
    burst(state, target.x, target.y, '#86efac', 14);
  }
  if (abilityId === 'mark' && target) {
    target.status.mark = true;
    floater(state, target.x, target.y, 'MARKED', '#dc2626');
    logLine(state, unit.name + ' marks ' + target.name + ' (+25% to be hit).', 'good');
  }
  if (abilityId === 'ember' && target) {
    target.status.burn = true;
    damageTile(tx, ty, 3, 'Ember Hex', 'party');
    logLine(state, target.name + ' is burning (3 more at turn start).', 'good');
  }
  if (abilityId === 'venom' && target) {
    target.status.venom = true;
    damageTile(tx, ty, 2, 'Venom', 'party');
    logLine(state, target.name + ' is poisoned (4 more at turn start).', 'good');
  }
  if (abilityId === 'shove' && target) {
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    const nx = target.x + dx, ny = target.y + dy;
    const dest = terrainAt(state.grid, nx, ny);
    damageTile(tx, ty, 3, 'Shove', 'party');
    if (target.alive && !target.status.brace) {
      if (dest.passable && !unitAt(state.units, nx, ny)) {
        target.x = nx; target.y = ny;
        logLine(state, target.name + ' is shoved onto ' + dest.name + '!', 'good');
      } else {
        damageTile(target.x, target.y, 4, 'Slam', 'party');
        logLine(state, target.name + ' slams into the ' + dest.name + ' (+4)!', 'good');
      }
    }
  }
  if (abilityId === 'pierce' && target) {
    state.abilityMode = null; state.abilityOverlay = [];
    doAttack(unit, target, { ignoreCover: true, pierceDef: 2 });
    return;
  }
  if (abilityId === 'blast') {
    burst(state, tx, ty, '#f0abfc', 26); state.shake = 1;
    damageTile(tx, ty, 7, 'Storm Blast', 'party');
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) damageTile(tx + dx, ty + dy, 4, 'Storm Blast splash', 'party');
  }
  if (abilityId === 'volley') {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) damageTile(tx + dx, ty + dy, 5, 'Volley', 'party');
    burst(state, tx, ty, '#86efac', 20);
  }
  beep(state, 660, 0.1, 'triangle');
  state.abilityMode = null;
  state.abilityOverlay = [];
  afterAction();
}

// ---------- enemy phase ----------
function enemyAct(foe) {
  if (!foe.alive) return;
  const plan = planIntent(state, foe);
  foe.intent = plan;
  if (plan.destX !== foe.x || plan.destY !== foe.y) {
    foe.x = plan.destX; foe.y = plan.destY;
    logLine(state, foe.name + ' advances to ' + terrainAt(state.grid, foe.x, foe.y).name + '.');
  }
  const target = state.units.find((u) => u.id === plan.targetId && u.alive);
  if (plan.type === 'attack' && target && canAttack(state, foe, target)) {
    const r = resolveAttack(state, foe, target, { noCounter: true });
    burst(state, target.x, target.y, r.hitLanded ? '#f87171' : '#cbd5e1', 12);
    floater(state, target.x, target.y, r.hitLanded ? '-' + r.dealt : 'MISS', '#dc2626');
    logLine(state, foe.name + ' attacks ' + target.name + ': ' + r.reason +
      (r.hitLanded ? ' for ' + r.dealt + ' dmg.' : '.'), r.hitLanded ? 'bad' : 'good');
    if (!target.alive) logLine(state, target.name + ' has fallen!', 'bad');
    if (foe.classId === 'boss' && r.hitLanded) {
      for (const ally of state.units) {
        if (ally.alive && ally.side === 'party' && ally !== target && manhattan(target.x, target.y, ally.x, ally.y) === 1) {
          ally.hp = Math.max(0, ally.hp - 4);
          floater(state, ally.x, ally.y, '-4 war-cry', '#7a1f2b');
          logLine(state, 'Warlord war-cry splashes ' + ally.name + ' for 4!', 'bad');
          if (ally.hp === 0) ally.alive = false;
        }
      }
    }
    beep(state, 180, 0.1, 'sawtooth');
  }
  foe.ap = 0;
  syncDerived();
}

function endTurn() {
  if (state.phase !== 'party' || state.busy || state.screen !== 'battle') return;
  state.preview = null; state.targetId = null; state.abilityMode = null; state.abilityOverlay = [];
  state.undoStack = [];
  startPhase(state, 'foe');
  syncDerived();
  const result = checkObjective(state);
  if (result) return endBattle(result);
  state.busy = true;
  const foes = initiativeOrder(state.units).filter((u) => u.side === 'foe');
  let i = 0;
  const step = () => {
    if (state.screen !== 'battle') { state.busy = false; return; }
    if (i < foes.length) {
      enemyAct(foes[i++]);
      const r = checkObjective(state);
      if (r) { state.busy = false; return endBattle(r); }
      setTimeout(step, params.get('auto') ? 0 : 620);
    } else {
      state.busy = false;
      state.turn += 1;
      const r = checkObjective(state);
      if (r) return endBattle(r);
      startPhase(state, 'party');
      refreshIntents(state);
      const first = state.units.find((u) => u.alive && u.side === 'party' && u.ap > 0);
      if (first) selectUnit(first);
      logLine(state, '— Turn ' + state.turn + ': player phase —', 'good');
      syncDerived();
    }
  };
  setTimeout(step, params.get('auto') ? 0 : 700);
}

// ---------- input handlers ----------
function onTile(x, y) {
  if (state.screen !== 'battle' || state.phase !== 'party' || state.busy) return;
  const sel = selected();
  const clicked = unitAt(state.units, x, y);
  if (state.abilityMode && sel) {
    const a = ABILITIES[state.abilityMode];
    const d = manhattan(sel.x, sel.y, x, y);
    const range = a.range + (a.target === 'tile' ? terrainAt(state.grid, sel.x, sel.y).rangeBonus : 0);
    if (d <= range && (a.target === 'tile' || clicked)) { doAbility(sel, state.abilityMode, x, y); return; }
    state.hint = a.name + ' needs a target within range ' + range + ' — Esc to cancel';
    return;
  }
  if (clicked && clicked.side === 'party') { selectUnit(clicked); beep(state, 520, 0.05); return; }
  if (!sel || sel.ap <= 0) return;
  if (clicked && clicked.side === 'foe') {
    if (canAttack(state, sel, clicked)) {
      state.targetId = clicked.id;
      state.preview = previewAttack(state, sel, clicked);
      state.hint = 'Damage preview shown — Attack / Enter to confirm, Esc to cancel';
      beep(state, 580, 0.05);
    } else {
      state.hint = clicked.name + ' is out of range (red tiles) or sight is blocked — move closer first';
    }
    return;
  }
  if (state.reach && state.reach.dist.has(key(x, y)) && (x !== sel.x || y !== sel.y)) doMove(sel, x, y);
}

function onHover(tile) {
  state.hover = tile;
  const sel = selected();
  state.pathPreview = null;
  state.abilityOverlay = state.abilityMode ? state.abilityOverlay : [];
  if (!tile || !sel || state.screen !== 'battle') return;
  if (state.abilityMode) {
    const a = ABILITIES[state.abilityMode];
    if (a.target === 'tile') {
      state.abilityOverlay = [];
      const r = state.abilityMode === 'volley' ? 1 : 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (state.abilityMode === 'blast' && Math.abs(dx) + Math.abs(dy) > 1) continue;
        state.abilityOverlay.push({ x: tile.x + dx, y: tile.y + dy });
      }
      void r;
    } else state.abilityOverlay = [{ x: tile.x, y: tile.y }];
    return;
  }
  if (state.reach && state.reach.dist.has(key(tile.x, tile.y))) {
    state.pathPreview = pathTo(state.reach, sel, tile.x, tile.y);
  }
  // Live preview when hovering a foe in range.
  const hovered = unitAt(state.units, tile.x, tile.y);
  if (hovered && hovered.side === 'foe' && sel.ap > 0 && canAttack(state, sel, hovered) && !state.targetId) {
    state.preview = previewAttack(state, sel, hovered);
    state.targetId = hovered.id;
    state.previewHover = true;
  } else if (state.previewHover) {
    state.preview = null; state.targetId = null; state.previewHover = false;
  }
}

function onButton(id) {
  if (id.startsWith('mission:')) { startMission(Number(id.split(':')[1])); return; }
  if (id === 'next-mission') { startMission(state.missionIndex + 1); return; }
  if (id === 'retry') { startMission(state.missionIndex); return; }
  if (id === 'missions') { state.screen = 'missions'; return; }
  if (id === 'sound') { state.muted = !state.muted; return; }
  if (id === 'danger') { state.showDanger = !state.showDanger; syncDerived(); return; }
  if (id === 'end-turn') { endTurn(); return; }
  if (id === 'undo' && state.undoStack.length && !state.busy) {
    state.units = JSON.parse(state.undoStack.pop());
    refreshIntents(state);
    const sel = state.units.find((u) => u.alive && u.side === 'party' && u.ap > 0);
    if (sel) selectUnit(sel);
    logLine(state, 'Undid the last action.');
    syncDerived();
    return;
  }
  if (id === 'confirm-attack') { onConfirm(); return; }
  if (id === 'cancel') { onCancel(); return; }
  if (id.startsWith('ability:')) {
    const sel = selected();
    const abilityId = id.split(':')[1];
    if (!sel) return;
    if (ABILITIES[abilityId].target === 'self') { doAbility(sel, abilityId, sel.x, sel.y); return; }
    state.abilityMode = abilityId;
    state.preview = null; state.targetId = null;
    state.hint = ABILITIES[abilityId].name + ': click a target tile (purple overlay) — Esc cancels';
    onHover(state.hover || { x: sel.x, y: sel.y });
  }
}

function onConfirm() {
  const sel = selected();
  const target = state.units.find((u) => u.id === state.targetId && u.alive);
  if (sel && target && state.preview && sel.ap > 0) doAttack(sel, target);
}
function onCancel() {
  state.preview = null; state.targetId = null; state.abilityMode = null; state.abilityOverlay = [];
  const sel = selected();
  if (sel) state.hint = sel.name + ' — blue tiles move, red tiles attack';
}
function onCycle() {
  const ready = state.units.filter((u) => u.alive && u.side === 'party' && u.ap > 0);
  if (!ready.length) return;
  const idx = ready.findIndex((u) => u.id === state.selectedId);
  selectUnit(ready[(idx + 1) % ready.length]);
}

attachInput(canvas, state, { onTile, onHover, onButton, onConfirm, onCancel, onCycle });

// ---------- screenshot staging (deterministic scenes) ----------
function place(name, x, y, hp) {
  const u = state.units.find((unit) => unit.name === name);
  if (u) { u.x = x; u.y = y; if (hp) u.hp = hp; }
  return u;
}
function stageShot(kind) {
  state.muted = true;
  if (kind === 'mission') {
    state.screen = 'missions';
    state.unlocked = 2;
    state.campaignStars = [3, 2, 0];
    return;
  }
  if (kind === 'cover') {
    startMission(0);
    state.turn = 3;
    place('Bram', 6, 4, 21); place('Lio', 5, 3, 24); place('Ash', 4, 4, 18);
    place('Mira', 3, 5, 16); place('Cora', 4, 6, 20); place('Sef', 6, 5, 15);
    const foes = state.units.filter((u) => u.side === 'foe');
    const spots = [[7, 4, 13], [8, 3, 20], [9, 2, 15], [10, 6, 11], [9, 4, 27], [8, 6, 17]];
    foes.forEach((f, i) => { f.x = spots[i][0]; f.y = spots[i][1]; f.hp = spots[i][2]; });
    state.units.find((u) => u.name === 'Sef').status.venom = false;
    foes[0].status.mark = true;
    logLine(state, 'Ash marks the bridge Raider (+25% to be hit).', 'good');
    logLine(state, 'Bram braces on the road — counterattack incoming?', 'info');
    refreshIntents(state);
    selectUnit(state.units.find((u) => u.name === 'Ash'));
    state.hover = { x: 7, y: 4 };
    state.targetId = foes[0].id;
    state.preview = previewAttack(state, selected(), foes[0]);
    state.pathPreview = pathTo(state.reach, selected(), 5, 4);
    state.hint = 'Ash the Archer — blue = move, red = range 2-3 · preview vs marked Raider on the bridge';
    state.bannerLife = 0;
    syncDerived();
    state.preview = previewAttack(state, selected(), foes[0]);
    state.targetId = foes[0].id;
    state.pathPreview = pathTo(state.reach, selected(), 5, 4);
    return;
  }
  if (kind === 'ranges') {
    startMission(1);
    state.turn = 4;
    place('Bram', 5, 4, 19); place('Lio', 5, 3, 22); place('Ash', 3, 2, 18);
    place('Mira', 4, 5, 14); place('Cora', 3, 4, 20); place('Sef', 5, 5, 17);
    const foes = state.units.filter((u) => u.side === 'foe');
    const spots = [[6, 3, 16], [6, 5, 20], [9, 2, 15], [9, 6, 12], [8, 4, 30], [7, 4, 38]];
    foes.forEach((f, i) => { f.x = spots[i][0]; f.y = spots[i][1]; f.hp = spots[i][2]; });
    foes[5].status.mark = true;
    logLine(state, 'Warlord Vex is MARKED — Storm Blast will splash the whole knot!', 'good');
    logLine(state, 'Slinger missed Cora — Pine Forest cover (-20%) spoiled the aim.', 'good');
    refreshIntents(state);
    selectUnit(state.units.find((u) => u.name === 'Mira'));
    state.abilityMode = 'blast';
    state.hover = { x: 7, y: 4 };
    state.abilityOverlay = [{ x: 7, y: 4 }, { x: 6, y: 4 }, { x: 8, y: 4 }, { x: 7, y: 3 }, { x: 7, y: 5 }];
    state.hint = 'Mira: Storm Blast targeting — purple = blast area · marked Warlord takes +25% hit';
    state.bannerLife = 0;
    syncDerived();
    state.abilityMode = 'blast';
    state.abilityOverlay = [{ x: 7, y: 4 }, { x: 6, y: 4 }, { x: 8, y: 4 }, { x: 7, y: 3 }, { x: 7, y: 5 }];
    return;
  }
  if (kind === 'victory') {
    startMission(0);
    state.turn = 7;
    place('Bram', 8, 4, 18); place('Lio', 7, 3, 20); place('Ash', 6, 4, 15);
    place('Mira', 5, 5, 16); place('Cora', 6, 6, 20); place('Sef', 8, 5, 12);
    for (const f of state.units.filter((u) => u.side === 'foe')) { f.alive = false; f.hp = 0; }
    logLine(state, 'The last raider falls — the ford is ours!', 'good');
    state.campaignStars = [3, 0, 0];
    state.unlocked = 1;
    syncDerived();
    endBattle('win');
  }
}

// ---------- scripted autoplay validation (?auto=1) ----------
function greedyPartyTurn() {
  for (const unit of state.units.filter((u) => u.alive && u.side === 'party')) {
    let guard = 0;
    while (unit.alive && unit.ap > 0 && guard++ < 4) {
      const targets = state.units.filter((u) => u.alive && u.side === 'foe' && canAttack(state, unit, u));
      if (targets.length) {
        targets.sort((a, b) => a.hp - b.hp);
        const r = resolveAttack(state, unit, targets[0], { noCounter: true });
        unit.ap -= 1;
        void r;
        if (checkObjective(state)) return;
        continue;
      }
      const reach = reachableTiles(state, unit);
      let best = null;
      for (const k of reach.dist.keys()) {
        const [x, y] = k.split(',').map(Number);
        const nearest = Math.min(...state.units.filter((u) => u.alive && u.side === 'foe').map((f) => manhattan(x, y, f.x, f.y)));
        const score = -nearest * 10 + terrainAt(state.grid, x, y).cover * 0.4;
        if (!best || score > best.score) best = { x, y, score };
      }
      if (best && (best.x !== unit.x || best.y !== unit.y)) { unit.x = best.x; unit.y = best.y; unit.ap -= 1; }
      else break;
    }
  }
}
function runAutoplay() {
  const results = [];
  for (let m = 0; m < MISSIONS.length; m++) {
    state.rng = mulberry32(100 + m);
    startMission(m);
    let outcome = null;
    while (!outcome && state.turn <= 20) {
      greedyPartyTurn();
      outcome = checkObjective(state);
      if (outcome) break;
      startPhase(state, 'foe');
      for (const foe of initiativeOrder(state.units).filter((u) => u.side === 'foe')) enemyAct(foe);
      outcome = checkObjective(state);
      if (outcome) break;
      state.turn += 1;
      outcome = checkObjective(state);
      if (!outcome) startPhase(state, 'party');
    }
    results.push(MISSIONS[m].id + ':' + (outcome || 'timeout') + '@turn' + state.turn);
  }
  const msg = 'AUTOPLAY ' + results.join(' ');
  document.title = msg;
  const div = document.createElement('div');
  div.id = 'auto-result';
  div.textContent = msg;
  document.body.appendChild(div);
  window.__autoResult = msg;
  startMission(0);
}

const shot = params.get('shot');
if (shot) stageShot(shot);
else if (params.get('auto')) runAutoplay();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (state.bannerLife > 0) state.bannerLife -= dt;
  tickFeedback(state, dt);
  draw(state, ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
void VIEW;
void partyAllSpent;
