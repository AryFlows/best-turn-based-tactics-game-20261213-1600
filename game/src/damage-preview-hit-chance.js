// Damage preview and hit chance: the exact maths shown to the player
// before confirming an attack, with a named breakdown of every modifier
// so a miss always has a visible reason (cover, hill, mark, brace...).
import { coverOf, defenseOf, terrainAt } from './grid-terrain-cover.js';
import { classOf, effectiveAtk, effectiveDef } from './unit-classes-abilities.js';

export function previewAttack(state, attacker, defender, opts = {}) {
  const lines = [];
  let hit = classOf(attacker).hit;
  lines.push(['Base hit', hit]);
  const cover = opts.ignoreCover ? 0 : coverOf(state.grid, defender);
  if (cover) { hit -= cover; lines.push([terrainAt(state.grid, defender.x, defender.y).name + ' cover', -cover]); }
  if (terrainAt(state.grid, attacker.x, attacker.y).name === 'High Hill') { hit += 10; lines.push(['High ground', 10]); }
  if (defender.status.mark) { hit += 25; lines.push(['Marked target', 25]); }
  if (attacker.status.rally) lines.push(['Rally aura', 0]);
  hit = Math.max(5, Math.min(100, hit));

  const atk = effectiveAtk(attacker);
  const def = Math.max(0, effectiveDef(defender) - (opts.pierceDef || 0)) + defenseOf(state.grid, defender);
  const damage = Math.max(1, atk - def);
  const critChance = 10;
  const critDamage = damage + 4;

  // Counterattack: defender strikes back if the attacker is in its range.
  let counter = null;
  if (!opts.noCounter && defender.alive) {
    const dc = classOf(defender);
    const d = Math.abs(attacker.x - defender.x) + Math.abs(attacker.y - defender.y);
    if (d >= dc.rangeMin && d <= dc.rangeMax) {
      const cHit = Math.max(5, Math.min(100, dc.hit - coverOf(state.grid, attacker)));
      const cDmg = Math.max(1, effectiveAtk(defender) - effectiveDef(attacker) - defenseOf(state.grid, attacker));
      counter = { hit: cHit, damage: cDmg, lethal: cDmg >= attacker.hp };
    }
  }
  return {
    hit, damage, critChance, critDamage, lines, counter,
    lethal: damage >= defender.hp,
    expected: Math.round(((hit / 100) * damage + (hit / 100) * (critChance / 100) * 4) * 10) / 10,
  };
}

// Resolve one attack with the seeded RNG; returns a readable report.
export function resolveAttack(state, attacker, defender, opts = {}) {
  const preview = previewAttack(state, attacker, defender, opts);
  const roll = Math.floor(state.rng() * 100) + 1;
  const hitLanded = roll <= preview.hit;
  const crit = hitLanded && state.rng() * 100 < preview.critChance;
  let dealt = 0;
  if (hitLanded) {
    dealt = crit ? preview.critDamage : preview.damage;
    defender.hp = Math.max(0, defender.hp - dealt);
    defender.flash = 1;
    if (defender.hp === 0) defender.alive = false;
  }
  const reason = hitLanded
    ? (crit ? 'critical hit!' : 'hit')
    : missReason(state, attacker, defender, roll, preview);
  return { preview, roll, hitLanded, crit, dealt, reason };
}

export function missReason(state, attacker, defender, roll, preview) {
  const cover = coverOf(state.grid, defender);
  if (cover >= 20) return 'missed — ' + terrainAt(state.grid, defender.x, defender.y).name + ' cover (-' + cover + '%) turned the blow (rolled ' + roll + ' vs ' + preview.hit + '%)';
  if (cover > 0) return 'missed — terrain cover (-' + cover + '%) spoiled the aim (rolled ' + roll + ' vs ' + preview.hit + '%)';
  return 'missed — rolled ' + roll + ' vs ' + preview.hit + '% hit chance';
}
