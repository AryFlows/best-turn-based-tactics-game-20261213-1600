// Movement and attack ranges: Dijkstra over terrain costs for the blue
// movement overlay, Manhattan rings for the red attack overlay, and the
// path preview line the player sees before committing a move.
import { COLS, ROWS, inBounds, terrainAt, manhattan, key, rangeBonusOf, hasLineOfSight } from './grid-terrain-cover.js';
import { classOf, effectiveMove } from './unit-classes-abilities.js';

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// All tiles a unit can reach this move, with cost and parent for paths.
export function reachableTiles(state, unit) {
  const budget = effectiveMove(unit);
  const dist = new Map();
  const parent = new Map();
  const start = key(unit.x, unit.y);
  dist.set(start, 0);
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, x, y] = queue.shift();
    if (cost > dist.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(state.grid, nx, ny);
      if (!t.passable) continue;
      const occupant = unitAt(state.units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass foes
      const next = cost + t.moveCost;
      if (next > budget) continue;
      const k = key(nx, ny);
      if (next < (dist.get(k) ?? Infinity)) {
        dist.set(k, next);
        parent.set(k, key(x, y));
        queue.push([next, nx, ny]);
      }
    }
  }
  // Cannot stop on another unit's tile.
  for (const k of [...dist.keys()]) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(state.units, x, y);
    if (occupant && occupant !== unit) dist.delete(k);
  }
  return { dist, parent };
}

export function pathTo(reach, unit, x, y) {
  const path = [];
  let k = key(x, y);
  if (!reach.dist.has(k)) return path;
  while (k) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    if (px === unit.x && py === unit.y) break;
    k = reach.parent.get(k);
  }
  return path;
}

// Tiles this unit could attack from where it stands (red overlay).
export function attackTilesFrom(state, unit, fromX = unit.x, fromY = unit.y) {
  const c = classOf(unit);
  const maxR = c.rangeMax + rangeBonusOf(state.grid, { x: fromX, y: fromY });
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = manhattan(fromX, fromY, x, y);
      if (d >= c.rangeMin && d <= maxR) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function canAttack(state, attacker, defender) {
  if (!attacker.alive || !defender.alive || attacker.side === defender.side) return false;
  const c = classOf(attacker);
  const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const maxR = c.rangeMax + rangeBonusOf(state.grid, attacker);
  if (d < c.rangeMin || d > maxR) return false;
  if (d > 1 && !hasLineOfSight(state.grid, attacker, defender)) return false;
  return true;
}

export function targetsInRange(state, unit) {
  return state.units.filter((u) => canAttack(state, unit, u));
}

// Danger zone: every tile any foe could strike next phase.
export function dangerTiles(state) {
  const danger = new Set();
  for (const foe of state.units) {
    if (!foe.alive || foe.side !== 'foe') continue;
    const reach = reachableTiles(state, foe);
    for (const k of reach.dist.keys()) {
      const [x, y] = k.split(',').map(Number);
      for (const t of attackTilesFrom(state, foe, x, y)) danger.add(key(t.x, t.y));
    }
  }
  return danger;
}
