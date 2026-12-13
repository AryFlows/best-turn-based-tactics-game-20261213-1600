// Campaign missions and objectives: three hand-built maps with
// different terrain puzzles and win conditions (rout, seize, defend).
// Map legend: . meadow  = road  F forest  H hill  ~ river  B bridge
//             # stone wall  * banner fort
export const MISSIONS = [
  {
    id: 'ford',
    title: 'Mission 1 · The Ember Ford',
    objective: 'Defeat all ember raiders',
    kind: 'rout',
    turnLimit: 12,
    brief: 'Cross the bridge, use the pines for cover, rout them by turn 12.',
    map: [
      '..F....~~..F',
      '.F...H.~~.H.',
      '....F..~~...',
      '.H.....BB.F.',
      '...F.=====..',
      '.....BB..F..',
      '.F...~~...H.',
      '...H.~~.F...',
      '..F..~~....F',
    ],
    party: [
      ['blade', 1, 4, 'Bram'], ['lance', 0, 3, 'Lio'], ['archer', 1, 6, 'Ash'],
      ['mage', 0, 5, 'Mira'], ['cleric', 0, 4, 'Cora'], ['scout', 2, 4, 'Sef'],
    ],
    foes: [
      ['raider', 8, 3, 'Raider'], ['raider', 9, 5, 'Raider'], ['slinger', 10, 2, 'Slinger'],
      ['slinger', 10, 6, 'Slinger'], ['brute', 9, 4, 'Brute'], ['raider', 8, 6, 'Raider'],
    ],
  },
  {
    id: 'fort',
    title: 'Mission 2 · Seize the Banner Fort',
    objective: 'Seize the fort (stand on *) or rout the foe',
    kind: 'seize',
    turnLimit: 10,
    brief: 'Hills extend your range; forest breaks their line of sight.',
    map: [
      '.F...#....F.',
      '...H.#.F....',
      '.F...#...H..',
      '.....##.....',
      '.H..F..*..F.',
      '.....##.....',
      '..F..#...F..',
      '....H#.H....',
      '.F...#....F.',
    ],
    party: [
      ['blade', 1, 4, 'Bram'], ['lance', 1, 3, 'Lio'], ['archer', 0, 2, 'Ash'],
      ['mage', 0, 6, 'Mira'], ['cleric', 0, 4, 'Cora'], ['scout', 2, 5, 'Sef'],
    ],
    foes: [
      ['raider', 6, 3, 'Raider'], ['raider', 6, 5, 'Raider'], ['slinger', 9, 2, 'Slinger'],
      ['slinger', 9, 6, 'Slinger'], ['brute', 8, 4, 'Brute'], ['boss', 7, 4, 'Warlord Vex'],
    ],
  },
  {
    id: 'stand',
    title: 'Mission 3 · Hold the High Road',
    objective: 'Survive 6 turns — keep the fort banner flying',
    kind: 'defend',
    turnLimit: 6,
    brief: 'Hold the fort and hills for 6 turns. Every cover tile counts.',
    map: [
      'F....==....F',
      '..H..==..H..',
      '....F==F....',
      '.F...==...F.',
      '.....*==....',
      '.H...==...H.',
      '....F==F....',
      '..H..==..H..',
      'F....==....F',
    ],
    party: [
      ['blade', 4, 4, 'Bram'], ['lance', 6, 3, 'Lio'], ['archer', 3, 2, 'Ash'],
      ['mage', 3, 6, 'Mira'], ['cleric', 4, 5, 'Cora'], ['scout', 6, 5, 'Sef'],
    ],
    foes: [
      ['raider', 9, 1, 'Raider'], ['raider', 9, 7, 'Raider'], ['slinger', 10, 4, 'Slinger'],
      ['brute', 8, 4, 'Brute'], ['raider', 2, 1, 'Raider'], ['raider', 2, 7, 'Raider'],
      ['boss', 10, 0, 'Warlord Vex'],
    ],
  },
];

// Returns 'win', 'lose' or null for the current battle state.
export function checkObjective(state) {
  const partyAlive = state.units.some((u) => u.alive && u.side === 'party');
  const foesAlive = state.units.some((u) => u.alive && u.side === 'foe');
  if (!partyAlive) return 'lose';
  if (!foesAlive) return 'win';
  const m = state.mission;
  if (m.kind === 'seize') {
    const seized = state.units.some((u) => u.alive && u.side === 'party' && state.grid[u.y][u.x] === '*');
    if (seized) return 'win';
  }
  if (m.kind === 'defend' && state.turn > m.turnLimit) return 'win';
  if (m.kind !== 'defend' && state.turn > m.turnLimit) return 'lose';
  return null;
}

export function starsFor(state) {
  const lost = state.units.filter((u) => u.side === 'party' && !u.alive).length;
  const fast = state.turn <= Math.ceil(state.mission.turnLimit * 0.6);
  if (lost === 0 && fast) return 3;
  if (lost <= 1) return 2;
  return 1;
}
