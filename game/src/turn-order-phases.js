// Turn order and phases: initiative strip ordering, phase banners,
// status ticks at turn start (burn/venom), cooldowns and AP refresh.
import { classOf } from './unit-classes-abilities.js';
import { logLine, floater } from './combat-log-feedback.js';

// Initiative: fastest first; the strip shows who is still to act.
export function initiativeOrder(units) {
  return units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) => classOf(b).speed - classOf(a).speed || a.id - b.id);
}

export function startPhase(state, side) {
  state.phase = side;
  state.banner = side === 'party' ? 'PLAYER PHASE' : 'ENEMY PHASE';
  state.bannerLife = 1.4;
  for (const u of state.units) {
    if (!u.alive || u.side !== side) continue;
    u.ap = u.maxAp;
    u.moved = false;
    u.acted = false;
    for (const k of Object.keys(u.cooldowns)) {
      if (u.cooldowns[k] > 0) u.cooldowns[k] -= 1;
    }
    tickStatuses(state, u);
  }
}

export function tickStatuses(state, unit) {
  if (unit.status.burn) {
    unit.hp = Math.max(0, unit.hp - 3);
    floater(state, unit.x, unit.y, '-3 burn', '#ff7a2f');
    logLine(state, unit.name + ' burns for 3.', 'bad');
    delete unit.status.burn;
    if (unit.hp === 0) { unit.alive = false; logLine(state, unit.name + ' falls to the flames!', 'bad'); }
  }
  if (unit.status.venom && unit.alive) {
    unit.hp = Math.max(0, unit.hp - 4);
    floater(state, unit.x, unit.y, '-4 venom', '#7ac74f');
    logLine(state, unit.name + ' suffers 4 venom damage.', 'bad');
    delete unit.status.venom;
    if (unit.hp === 0) { unit.alive = false; logLine(state, unit.name + ' succumbs to venom!', 'bad'); }
  }
  // One-turn buffs expire at the start of the owner's next phase.
  delete unit.status.brace;
  delete unit.status.rally;
  delete unit.status.dash;
}

export function partyAllSpent(state) {
  return state.units
    .filter((u) => u.alive && u.side === 'party')
    .every((u) => u.ap <= 0);
}
