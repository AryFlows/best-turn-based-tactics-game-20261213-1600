// Enemy AI and intents: each raider telegraphs its plan (attack whom,
// advance where) above its head, then executes it on the enemy phase.
// The AI hunts the weakest reachable target, prefers kills and cover,
// and the warlord boss splashes neighbours with a war-cry strike.
import { manhattan, coverOf, key } from './grid-terrain-cover.js';
import { classOf } from './unit-classes-abilities.js';
import { reachableTiles, canAttack } from './movement-attack-ranges.js';
import { previewAttack } from './damage-preview-hit-chance.js';

// Best plan for one foe: {type, targetId, destX, destY, label}
export function planIntent(state, foe) {
  if (!foe.alive) return null;
  const reach = reachableTiles(state, foe);
  const prey = state.units.filter((u) => u.alive && u.side === 'party');
  let best = null;
  for (const k of reach.dist.keys()) {
    const [x, y] = k.split(',').map(Number);
    const ghost = { ...foe, x, y };
    for (const target of prey) {
      if (!canAttack(state, ghost, target)) continue;
      const p = previewAttack(state, ghost, target, { noCounter: true });
      let score = p.expected * 10;
      if (p.lethal) score += 120;                       // secure the kill
      score += (target.maxHp - target.hp) * 1.5;        // finish the wounded
      score += coverOf(state.grid, ghost) * 0.6;        // stand in cover
      if (target.classId === 'cleric' || target.classId === 'mage') score += 14;
      if (p.counter && p.counter.lethal) score -= 60;   // fear the counter
      if (!best || score > best.score) {
        best = { type: 'attack', targetId: target.id, destX: x, destY: y, score,
                 label: '⚔ ' + target.name };
      }
    }
  }
  if (best) return best;
  // No attack reachable: advance toward the nearest party member,
  // ending on cover when possible.
  let bestMove = null;
  for (const k of reach.dist.keys()) {
    const [x, y] = k.split(',').map(Number);
    const nearest = Math.min(...prey.map((t) => manhattan(x, y, t.x, t.y)));
    const score = -nearest * 10 + coverOf(state.grid, { x, y }) * 0.5;
    if (!bestMove || score > bestMove.score) {
      bestMove = { type: 'move', targetId: null, destX: x, destY: y, score, label: '➜ advance' };
    }
  }
  if (bestMove && (bestMove.destX !== foe.x || bestMove.destY !== foe.y)) return bestMove;
  return { type: 'wait', targetId: null, destX: foe.x, destY: foe.y, label: '… hold' };
}

export function refreshIntents(state) {
  for (const foe of state.units) {
    if (foe.side === 'foe') foe.intent = planIntent(state, foe);
  }
}

export function intentSummary(state) {
  return state.units
    .filter((u) => u.alive && u.side === 'foe' && u.intent)
    .map((u) => classOf(u).name + ': ' + u.intent.label)
    .join(' · ');
}

export { key };
