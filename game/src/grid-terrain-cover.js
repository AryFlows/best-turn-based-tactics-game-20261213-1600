// Grid, terrain and cover: every tile type, what it costs to cross,
// how much cover it gives, and how the battlefield maps are read.
export const COLS = 12;
export const ROWS = 9;

export const TERRAIN = {
  '.': { name: 'Meadow', moveCost: 1, cover: 0, defense: 0, rangeBonus: 0, passable: true, color: '#8fce62', edge: '#79b954' },
  '=': { name: 'Road', moveCost: 1, cover: 0, defense: 0, rangeBonus: 0, passable: true, color: '#e8cf9a', edge: '#d9bc7c' },
  'F': { name: 'Pine Forest', moveCost: 2, cover: 20, defense: 1, rangeBonus: 0, passable: true, color: '#5da653', edge: '#4c8f43' },
  'H': { name: 'High Hill', moveCost: 2, cover: 10, defense: 1, rangeBonus: 1, passable: true, color: '#d9b26a', edge: '#c29c4f' },
  '~': { name: 'River', moveCost: 99, cover: 0, defense: 0, rangeBonus: 0, passable: false, color: '#4aa8d8', edge: '#3790c2' },
  'B': { name: 'Bridge', moveCost: 1, cover: 0, defense: 0, rangeBonus: 0, passable: true, color: '#b07a45', edge: '#96633a' },
  '#': { name: 'Stone Wall', moveCost: 99, cover: 0, defense: 0, rangeBonus: 0, passable: false, color: '#9aa3ad', edge: '#7d868f' },
  '*': { name: 'Banner Fort', moveCost: 1, cover: 30, defense: 2, rangeBonus: 0, passable: true, color: '#f2c14e', edge: '#d9a832' },
};

export function parseMap(rows) {
  return rows.map((row) => row.split(''));
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

export function terrainAt(grid, x, y) {
  if (!inBounds(x, y)) return TERRAIN['#'];
  return TERRAIN[grid[y][x]] || TERRAIN['.'];
}

export function coverOf(grid, unit) {
  return terrainAt(grid, unit.x, unit.y).cover;
}

export function defenseOf(grid, unit) {
  return terrainAt(grid, unit.x, unit.y).defense;
}

export function rangeBonusOf(grid, unit) {
  return terrainAt(grid, unit.x, unit.y).rangeBonus;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function key(x, y) {
  return x + ',' + y;
}

// Line of sight: walls and forest block shots; hills see over forest.
export function hasLineOfSight(grid, from, to) {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) * 2;
  if (steps === 0) return true;
  const onHill = terrainAt(grid, from.x, from.y).name === 'High Hill';
  for (let i = 1; i < steps; i++) {
    const x = Math.round(from.x + ((to.x - from.x) * i) / steps);
    const y = Math.round(from.y + ((to.y - from.y) * i) / steps);
    if (x === to.x && y === to.y) continue;
    const t = terrainAt(grid, x, y);
    if (t.name === 'Stone Wall') return false;
    if (t.name === 'Pine Forest' && !onHill) return false;
  }
  return true;
}
