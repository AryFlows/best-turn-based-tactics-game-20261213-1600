// Render battlefield and HUD: the whole canvas — grid with terrain,
// translucent movement/attack overlays that never hide the board,
// distinct unit silhouettes, enemy intent icons, turn-order strip,
// damage-preview panel, ability buttons, combat log and legend.
import { COLS, ROWS, TERRAIN, terrainAt, key } from './grid-terrain-cover.js';
import { CLASSES, ABILITIES, classOf, abilityReady } from './unit-classes-abilities.js';
import { MISSIONS, starsFor } from './campaign-missions-objectives.js';

export const VIEW = { w: 1280, h: 720, bx: 16, by: 104, tile: 60, px: 748, pw: 516 };
export const tileCenter = (x, y) => ({
  cx: VIEW.bx + x * VIEW.tile + VIEW.tile / 2,
  cy: VIEW.by + y * VIEW.tile + VIEW.tile / 2,
});

const INK = '#1d2a38';
const PAPER = '#fdf6e3';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function text(ctx, s, x, y, size, color = INK, bold = false, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = (bold ? '700 ' : '500 ') + size + 'px system-ui, sans-serif';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function button(state, ctx, x, y, w, h, id, label, opts = {}) {
  const hover = state.mouse.x >= x && state.mouse.x <= x + w && state.mouse.y >= y && state.mouse.y <= y + h;
  ctx.fillStyle = opts.disabled ? '#c9c2ae' : opts.active ? '#ffb703' : hover ? '#ffe29a' : PAPER;
  rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 16, opts.disabled ? '#7a7462' : INK, true, 'center');
  if (!opts.disabled) state.buttons.push({ x, y, w, h, id });
}

export function draw(state, ctx) {
  state.buttons = [];
  ctx.save();
  if (state.shake > 0) ctx.translate((state.rng() - 0.5) * 6 * state.shake, (state.rng() - 0.5) * 6 * state.shake);
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#bfe8ff'); grad.addColorStop(1, '#eaf7d8');
  ctx.fillStyle = grad; ctx.fillRect(-10, -10, VIEW.w + 20, VIEW.h + 20);
  if (state.screen === 'missions') drawMissionSelect(state, ctx);
  else {
    drawBattle(state, ctx);
    if (state.screen === 'victory' || state.screen === 'defeat') drawEndScreen(state, ctx);
  }
  ctx.restore();
}

// ---------- mission select / title ----------
function drawMissionSelect(state, ctx) {
  text(ctx, '⚑ TIDEBOUND BANNER', VIEW.w / 2, 52, 52, '#14532d', true, 'center');
  text(ctx, 'Turn-based tactics · 6 banner classes · terrain cover · telegraphed enemy intents', VIEW.w / 2, 94, 19, INK, false, 'center');
  MISSIONS.forEach((m, i) => {
    const x = 40 + i * 410, y = 124, w = 390, h = 442;
    const locked = i > state.unlocked;
    ctx.fillStyle = locked ? '#d8d2c0' : PAPER; rr(ctx, x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, m.title, x + w / 2, y + 30, 21, INK, true, 'center');
    // mini map
    const tw = 27;
    m.map.forEach((row, ry) => row.split('').forEach((ch, rx) => {
      ctx.fillStyle = TERRAIN[ch].color;
      ctx.fillRect(x + 33 + rx * tw, y + 56 + ry * tw, tw - 2, tw - 2);
    }));
    for (const [cid, ux, uy] of m.party) dot(ctx, x + 33 + ux * tw + 12, y + 56 + uy * tw + 12, CLASSES[cid].color);
    for (const [cid, ux, uy] of m.foes) dot(ctx, x + 33 + ux * tw + 12, y + 56 + uy * tw + 12, CLASSES[cid].color);
    text(ctx, '🎯 ' + m.objective, x + w / 2, y + 338, 15.5, '#8a3b12', true, 'center');
    wrap(ctx, m.brief, x + 24, y + 356, w - 48, 14.5, 18);
    if (state.campaignStars[i]) text(ctx, '★'.repeat(state.campaignStars[i]) + '☆'.repeat(3 - state.campaignStars[i]), x + w / 2, y + 314, 20, '#e0a81c', true, 'center');
    button(state, ctx, x + 95, y + h - 52, 200, 44, 'mission:' + i, locked ? '🔒 Locked' : '▶ Play mission', { disabled: locked, size: 18 });
  });
  // terrain legend strip
  let lx = 60;
  text(ctx, 'Terrain:', lx, 588, 17, INK, true); lx += 86;
  for (const ch of ['F', 'H', '~', 'B', '#', '*', '=']) {
    ctx.fillStyle = TERRAIN[ch].color; rr(ctx, lx, 572, 30, 30, 6); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
    const label = { F: 'Forest +20% cover', H: 'Hill +1 range', '~': 'River blocked', B: 'Bridge', '#': 'Wall blocks sight', '*': 'Fort +30% cover', '=': 'Road' }[ch];
    text(ctx, label, lx + 36, 588, 15, INK, false);
    lx += 36 + ctx.measureText(label).width + 22;
  }
  text(ctx, 'Click a unit → blue tiles move, red tiles attack · Tab cycle · Enter confirm · E end turn · Esc cancel', VIEW.w / 2, 640, 17, INK, true, 'center');
  text(ctx, 'Every enemy shows its intent (⚔ target / ➜ advance). Damage preview explains every modifier before you commit.', VIEW.w / 2, 672, 16, '#41566b', false, 'center');
}
function dot(ctx, x, y, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
}
function wrap(ctx, s, x, y, maxW, size, lineH) {
  ctx.font = '500 ' + size + 'px system-ui, sans-serif';
  const words = s.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW) { text(ctx, line, x, yy, size); line = ''; yy += lineH; }
    line += w + ' ';
  }
  text(ctx, line, x, yy, size);
}

// ---------- battle ----------
function drawBattle(state, ctx) {
  drawTopBar(state, ctx);
  drawInitiativeStrip(state, ctx);
  drawBoard(state, ctx);
  drawPanel(state, ctx);
  // bottom hint bar
  ctx.fillStyle = 'rgba(29,42,56,0.92)'; rr(ctx, 16, 652, 720, 52, 10); ctx.fill();
  const hint = state.hint || 'Select a unit — blue = move, red = attack range';
  text(ctx, hint, 32, 678, hint.length > 66 ? 14.5 : 17, '#fff', true);
  if (state.bannerLife > 0) {
    ctx.fillStyle = state.phase === 'party' ? 'rgba(20,83,45,0.88)' : 'rgba(122,31,43,0.88)';
    rr(ctx, 190, 300, 400, 72, 14); ctx.fill();
    text(ctx, state.banner, 390, 337, 40, '#fff', true, 'center');
  }
}

function drawTopBar(state, ctx) {
  ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, VIEW.w, 54);
  text(ctx, '⚑ Tidebound Banner', 18, 28, 24, '#fff', true);
  text(ctx, state.mission.title, 300, 28, 19, '#ffe29a', true);
  const foes = state.units.filter((u) => u.alive && u.side === 'foe').length;
  const party = state.units.filter((u) => u.alive && u.side === 'party').length;
  text(ctx, '🎯 ' + state.mission.objective, 640, 28, 17, '#fff', true);
  text(ctx, 'Turn ' + state.turn + '/' + state.mission.turnLimit + ' · ⚑' + party + ' vs ⚔' + foes, 1264, 28, 18, '#fff', true, 'right');
}

function drawInitiativeStrip(state, ctx) {
  text(ctx, 'Turn order', 18, 78, 15, INK, true);
  const order = state.initiative;
  order.forEach((u, i) => {
    const x = 108 + i * 62, y = 58;
    const spent = u.side === 'party' ? u.ap <= 0 : state.phase === 'party';
    ctx.fillStyle = u.side === 'party' ? '#dff0ff' : '#ffe0d6';
    rr(ctx, x, y, 56, 40, 9); ctx.fill();
    ctx.strokeStyle = state.selectedId === u.id ? '#ffb703' : INK;
    ctx.lineWidth = state.selectedId === u.id ? 4 : 2; ctx.stroke();
    ctx.globalAlpha = spent && u.side === 'party' ? 0.45 : 1;
    drawUnitGlyph(ctx, u, x + 17, y + 20, 13);
    text(ctx, u.name.slice(0, 5), x + 40, y + 13, 11.5, INK, true, 'center');
    text(ctx, '♥' + u.hp, x + 40, y + 29, 12, '#b91c1c', true, 'center');
    ctx.globalAlpha = 1;
    if (i < order.length - 1) text(ctx, '›', x + 59, y + 20, 18, INK, true, 'center');
  });
  const phaseLabel = state.phase === 'party' ? '🟢 PLAYER PHASE' : '🔴 ENEMY PHASE';
  text(ctx, phaseLabel, 1264, 78, 19, state.phase === 'party' ? '#14532d' : '#7a1f2b', true, 'right');
}

function drawBoard(state, ctx) {
  const { bx, by, tile } = VIEW;
  ctx.fillStyle = 'rgba(29,42,56,0.25)'; rr(ctx, bx - 6, by - 2, COLS * tile + 12, ROWS * tile + 12, 12); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const ch = state.grid[y][x];
    const t = TERRAIN[ch];
    ctx.fillStyle = (x + y) % 2 ? t.color : shade(t.color, 8);
    ctx.fillRect(bx + x * tile, by + y * tile, tile, tile);
    ctx.strokeStyle = 'rgba(29,42,56,0.18)'; ctx.lineWidth = 1;
    ctx.strokeRect(bx + x * tile + 0.5, by + y * tile + 0.5, tile - 1, tile - 1);
    drawTerrainDeco(ctx, ch, bx + x * tile, by + y * tile, tile);
  }
  // danger zone under everything else
  if (state.showDanger) for (const k of state.danger) {
    const [x, y] = k.split(',').map(Number);
    ctx.fillStyle = 'rgba(220,38,38,0.16)';
    ctx.fillRect(bx + x * tile + 3, by + y * tile + 3, tile - 6, tile - 6);
  }
  // movement overlay (blue, translucent, board stays readable)
  if (state.reach) for (const [k, cost] of state.reach.dist) {
    const [x, y] = k.split(',').map(Number);
    ctx.fillStyle = 'rgba(37,99,235,0.26)';
    rr(ctx, bx + x * tile + 3, by + y * tile + 3, tile - 6, tile - 6, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(37,99,235,0.85)'; ctx.lineWidth = 2; ctx.stroke();
    if (cost > 0) text(ctx, String(cost), bx + x * tile + 11, by + y * tile + 11, 12, '#1e3a8a', true, 'center');
  }
  // attack overlay (red ring tiles)
  for (const t of state.attackOverlay || []) {
    ctx.fillStyle = 'rgba(220,38,38,0.17)';
    rr(ctx, bx + t.x * tile + 3, by + t.y * tile + 3, tile - 6, tile - 6, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(185,28,28,0.9)'; ctx.lineWidth = 2; ctx.stroke();
  }
  // ability area overlay (purple)
  for (const t of state.abilityOverlay || []) {
    ctx.fillStyle = 'rgba(147,51,234,0.38)';
    rr(ctx, bx + t.x * tile + 3, by + t.y * tile + 3, tile - 6, tile - 6, 8); ctx.fill();
    ctx.strokeStyle = '#7e22ce'; ctx.lineWidth = 3; ctx.stroke();
  }
  // path preview with AP cost
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
    ctx.beginPath();
    state.pathPreview.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.cx, c.cy); else ctx.lineTo(c.cx, c.cy);
    });
    ctx.stroke();
    ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 4; ctx.stroke();
    const end = state.pathPreview[state.pathPreview.length - 1];
    const c = tileCenter(end.x, end.y);
    ctx.fillStyle = '#1e3a8a'; rr(ctx, c.cx - 34, c.cy - 46, 68, 22, 7); ctx.fill();
    text(ctx, 'move · 1 AP', c.cx, c.cy - 35, 13, '#fff', true, 'center');
  }
  // hover / cursor tile
  if (state.hover) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
    ctx.strokeRect(bx + state.hover.x * tile + 2, by + state.hover.y * tile + 2, tile - 4, tile - 4);
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.strokeRect(bx + state.hover.x * tile + 2, by + state.hover.y * tile + 2, tile - 4, tile - 4);
  }
  // units sorted by row for overlap sanity
  const units = state.units.filter((u) => u.alive).slice().sort((a, b) => a.y - b.y);
  for (const u of units) drawUnit(state, ctx, u);
  // particles + floaters
  for (const p of state.particles) {
    const c = tileCenter(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(c.cx, c.cy, 5, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const c = tileCenter(f.x, f.y);
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    text(ctx, f.text, c.cx, c.cy - 34, 22, f.color, true, 'center');
  }
  ctx.globalAlpha = 1;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amt), g = Math.min(255, ((n >> 8) & 255) + amt), b = Math.min(255, (n & 255) + amt);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function drawTerrainDeco(ctx, ch, x, y, s) {
  ctx.save();
  if (ch === 'F') {
    for (const [ox, oy, h] of [[16, 40, 30], [34, 44, 36], [46, 38, 26]]) {
      ctx.fillStyle = '#2f6b33';
      ctx.beginPath(); ctx.moveTo(x + ox, y + oy - h); ctx.lineTo(x + ox - 11, y + oy); ctx.lineTo(x + ox + 11, y + oy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b4423'; ctx.fillRect(x + ox - 2, y + oy, 4, 6);
    }
  } else if (ch === 'H') {
    ctx.strokeStyle = 'rgba(146,104,40,0.8)'; ctx.lineWidth = 3;
    for (const r of [10, 18, 26]) { ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2 + 8, r, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); }
    text(ctx, '▲', x + s / 2, y + 14, 14, '#926828', true, 'center');
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
    for (const oy of [18, 32, 46]) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) ctx.lineTo(x + 6 + i * 12, y + oy + (i % 2 ? -4 : 4));
      ctx.stroke();
    }
  } else if (ch === 'B') {
    ctx.fillStyle = '#8a5a30';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 4, y + 6 + i * 14, s - 8, 9);
    ctx.strokeStyle = '#5f3d1e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + 4, y + s - 4); ctx.moveTo(x + s - 4, y + 4); ctx.lineTo(x + s - 4, y + s - 4); ctx.stroke();
  } else if (ch === '#') {
    ctx.fillStyle = '#7d868f'; rr(ctx, x + 4, y + 8, s - 8, s - 16, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(29,42,56,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 4, y + 26); ctx.lineTo(x + s - 4, y + 26); ctx.moveTo(x + 4, y + 42); ctx.lineTo(x + s - 4, y + 42);
    ctx.moveTo(x + 24, y + 8); ctx.lineTo(x + 24, y + 26); ctx.moveTo(x + 40, y + 26); ctx.lineTo(x + 40, y + 42); ctx.stroke();
  } else if (ch === '*') {
    ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + 30, y + 52); ctx.lineTo(x + 30, y + 10); ctx.stroke();
    ctx.fillStyle = '#14532d';
    ctx.beginPath(); ctx.moveTo(x + 30, y + 10); ctx.lineTo(x + 52, y + 18); ctx.lineTo(x + 30, y + 27); ctx.closePath(); ctx.fill();
    text(ctx, '★', x + 14, y + 16, 16, '#8a5a10', true, 'center');
  } else if (ch === '=') {
    ctx.fillStyle = 'rgba(146,104,40,0.55)';
    for (const [ox, oy] of [[14, 16], [40, 30], [20, 46]]) { ctx.beginPath(); ctx.arc(x + ox, y + oy, 3.5, 0, 7); ctx.fill(); }
  }
  ctx.restore();
}

// Distinct silhouettes per class: shield+sword, long lance, bow, wizard
// hat, healer cross, hood+dagger; raiders get axes, boss a crown.
export function drawUnitGlyph(ctx, u, cx, cy, r) {
  const c = classOf(u);
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, c.glyph, cx, cy + 1, r * 1.05, '#fff', true, 'center');
}

function drawUnit(state, ctx, u) {
  const { cx, cy } = tileCenter(u.x, u.y);
  const c = classOf(u);
  const spent = u.side === 'party' && u.ap <= 0 && state.phase === 'party';
  ctx.save();
  if (spent) ctx.globalAlpha = 0.55;
  // shadow + selection ring
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 22, 20, 7, 0, 0, 7); ctx.fill();
  if (state.selectedId === u.id) {
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy + 2, 27, 0, 7); ctx.stroke();
  }
  if (state.targetId === u.id) {
    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy + 2, 27, 0, 7); ctx.stroke();
    text(ctx, '◎', cx, cy - 40, 24, '#dc2626', true, 'center');
  }
  const bob = Math.sin(state.time * 2.4 + u.id * 1.7) * 1.6;
  const by = cy + bob;
  // body
  ctx.fillStyle = u.flash > 0.4 ? '#ffffff' : c.color;
  rr(ctx, cx - 15, by - 6, 30, 30, 10); ctx.fill();
  ctx.strokeStyle = c.dark; ctx.lineWidth = 2.5; ctx.stroke();
  // head
  ctx.fillStyle = '#ffd9b3'; ctx.beginPath(); ctx.arc(cx, by - 14, 10, 0, 7); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  drawClassGear(ctx, u, cx, by);
  // name
  text(ctx, u.name, cx, cy + 34, 12, '#fff', true, 'center');
  ctx.restore();
  // HP bar + AP pips (always full opacity)
  const w = 46;
  ctx.fillStyle = 'rgba(29,42,56,0.85)'; rr(ctx, cx - w / 2 - 1, cy - 34, w + 2, 10, 4); ctx.fill();
  ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#4ade80' : u.hp / u.maxHp > 0.25 ? '#facc15' : '#f87171';
  rr(ctx, cx - w / 2, cy - 33, w * Math.max(0, u.hp / u.maxHp), 8, 3); ctx.fill();
  text(ctx, u.hp + '/' + u.maxHp, cx, cy - 29, 10, INK, true, 'center');
  for (let i = 0; i < u.maxAp; i++) {
    ctx.fillStyle = i < u.ap ? '#38bdf8' : 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(cx - 8 + i * 16, cy - 40, 5, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke();
  }
  // status tags
  const tags = [];
  if (u.status.mark) tags.push(['MARK', '#dc2626']);
  if (u.status.burn) tags.push(['BURN', '#ea580c']);
  if (u.status.venom) tags.push(['VENOM', '#65a30d']);
  if (u.status.brace) tags.push(['BRACE', '#2563eb']);
  if (u.status.rally) tags.push(['RALLY', '#d97706']);
  tags.forEach(([label, color], i) => {
    ctx.fillStyle = color; rr(ctx, cx + 16, cy - 34 + i * 15, 44, 13, 4); ctx.fill();
    text(ctx, label, cx + 38, cy - 27 + i * 15, 10, '#fff', true, 'center');
  });
  // enemy intent bubble
  if (u.side === 'foe' && u.intent && state.phase === 'party') {
    const label = u.intent.label;
    ctx.font = '700 13px system-ui, sans-serif';
    const wdt = ctx.measureText(label).width + 16;
    ctx.fillStyle = u.intent.type === 'attack' ? '#7a1f2b' : 'rgba(29,42,56,0.88)';
    rr(ctx, cx - wdt / 2, cy - 66, wdt, 20, 8); ctx.fill();
    text(ctx, label, cx, cy - 55, 13, '#fff', true, 'center');
  }
}

function drawClassGear(ctx, u, cx, by) {
  ctx.save();
  ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  if (u.classId === 'blade') {
    ctx.strokeStyle = '#e5e7eb'; ctx.beginPath(); ctx.moveTo(cx + 14, by + 8); ctx.lineTo(cx + 26, by - 14); ctx.stroke();
    ctx.fillStyle = '#93c5fd'; rr(ctx, cx - 24, by - 4, 13, 20, 5); ctx.fill(); ctx.strokeStyle = '#1d4e96'; ctx.lineWidth = 2; ctx.stroke();
  } else if (u.classId === 'lance') {
    ctx.strokeStyle = '#8a5a30'; ctx.beginPath(); ctx.moveTo(cx + 8, by + 16); ctx.lineTo(cx + 26, by - 24); ctx.stroke();
    ctx.fillStyle = '#e5e7eb'; ctx.beginPath(); ctx.moveTo(cx + 26, by - 24); ctx.lineTo(cx + 20, by - 14); ctx.lineTo(cx + 30, by - 13); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c4b5fd'; ctx.beginPath(); ctx.moveTo(cx + 22, by - 16); ctx.lineTo(cx + 32, by - 10); ctx.lineTo(cx + 21, by - 6); ctx.closePath(); ctx.fill();
  } else if (u.classId === 'archer') {
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.arc(cx + 16, by, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx + 21, by - 14); ctx.lineTo(cx + 21, by + 14); ctx.stroke();
    ctx.fillStyle = '#2e9e5b'; ctx.beginPath(); ctx.arc(cx, by - 17, 10, Math.PI, 0); ctx.fill();
  } else if (u.classId === 'mage') {
    ctx.fillStyle = '#7e22ce';
    ctx.beginPath(); ctx.moveTo(cx, by - 38); ctx.lineTo(cx - 13, by - 16); ctx.lineTo(cx + 13, by - 16); ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 16, by - 18, 32, 5);
    ctx.strokeStyle = '#8a5a30'; ctx.beginPath(); ctx.moveTo(cx + 16, by + 16); ctx.lineTo(cx + 20, by - 16); ctx.stroke();
    ctx.fillStyle = '#f0abfc'; ctx.beginPath(); ctx.arc(cx + 20, by - 19, 6, 0, 7); ctx.fill();
  } else if (u.classId === 'cleric') {
    ctx.fillStyle = '#fff'; rr(ctx, cx - 4, by - 2, 8, 20, 2); ctx.fill(); rr(ctx, cx - 10, by + 3, 20, 8, 2); ctx.fill();
    ctx.strokeStyle = '#d97706'; ctx.beginPath(); ctx.arc(cx, by - 15, 13, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  } else if (u.classId === 'scout') {
    ctx.fillStyle = '#0f7378'; ctx.beginPath(); ctx.arc(cx, by - 13, 12, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = '#e5e7eb'; ctx.beginPath(); ctx.moveTo(cx + 13, by + 10); ctx.lineTo(cx + 24, by - 2); ctx.stroke();
  } else if (u.classId === 'boss') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(cx - 11, by - 20); ctx.lineTo(cx - 11, by - 30); ctx.lineTo(cx - 4, by - 23);
    ctx.lineTo(cx, by - 33); ctx.lineTo(cx + 4, by - 23); ctx.lineTo(cx + 11, by - 30); ctx.lineTo(cx + 11, by - 20);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e5e7eb'; ctx.beginPath(); ctx.moveTo(cx + 14, by + 10); ctx.lineTo(cx + 27, by - 12); ctx.stroke();
  } else if (u.classId === 'brute') {
    ctx.strokeStyle = '#8a5a30'; ctx.beginPath(); ctx.moveTo(cx + 14, by + 14); ctx.lineTo(cx + 22, by - 14); ctx.stroke();
    ctx.fillStyle = '#d1d5db'; ctx.beginPath(); ctx.arc(cx + 24, by - 12, 10, -1.4, 1.4); ctx.fill();
  } else if (u.classId === 'slinger') {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx + 18, by - 12, 9, 0, 7); ctx.stroke();
    ctx.fillStyle = '#9ca3af'; ctx.beginPath(); ctx.arc(cx + 27, by - 12, 4, 0, 7); ctx.fill();
  } else {
    ctx.strokeStyle = '#8a5a30'; ctx.beginPath(); ctx.moveTo(cx + 13, by + 12); ctx.lineTo(cx + 20, by - 10); ctx.stroke();
    ctx.fillStyle = '#d1d5db'; ctx.beginPath(); ctx.arc(cx + 21, by - 9, 8, -1.4, 1.4); ctx.fill();
  }
  ctx.restore();
}

// ---------- right panel ----------
function drawPanel(state, ctx) {
  const { px, pw } = VIEW;
  ctx.fillStyle = 'rgba(253,246,227,0.96)'; rr(ctx, px, 104, pw, 540, 14); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
  const sel = state.units.find((u) => u.id === state.selectedId && u.alive);
  const hoverUnit = state.hover ? state.units.find((u) => u.alive && u.x === state.hover.x && u.y === state.hover.y) : null;
  const shown = sel || hoverUnit;
  let y = 104;
  if (shown) y = drawUnitCard(state, ctx, shown, px, y, pw);
  if (state.preview && sel) y = drawDamagePreview(state, ctx, px, y, pw);
  else if (shown && shown.side === 'party') y = drawAbilities(state, ctx, shown, px, y, pw);
  else y = drawLegend(state, ctx, px, y, pw);
  // combat log
  const logY = 104 + 540 - 148;
  ctx.fillStyle = '#1d2a38'; rr(ctx, px + 12, logY, pw - 24, 96, 10); ctx.fill();
  text(ctx, '📜 Combat log', px + 24, logY + 16, 15, '#ffe29a', true);
  state.log.slice(-4).forEach((entry, i) => {
    const color = entry.kind === 'good' ? '#86efac' : entry.kind === 'bad' ? '#fca5a5' : '#e5e7eb';
    text(ctx, '· ' + entry.text.slice(0, 62), px + 24, logY + 38 + i * 16, 13.5, color);
  });
  // action buttons row
  const by = 104 + 540 - 44;
  button(state, ctx, px + 12, by, 150, 38, 'end-turn', '⏭ End turn (E)', { disabled: state.phase !== 'party', size: 15 });
  button(state, ctx, px + 172, by, 104, 38, 'undo', '↩ Undo', { disabled: !state.undoStack.length, size: 15 });
  button(state, ctx, px + 286, by, 118, 38, 'danger', state.showDanger ? '⚠ Danger ON' : '⚠ Danger', { active: state.showDanger, size: 15 });
  button(state, ctx, px + 414, by, 90, 38, 'sound', state.muted ? '🔇 Muted' : '🔊 Sound', { size: 15 });
}

function drawUnitCard(state, ctx, u, px, y, pw) {
  const c = classOf(u);
  ctx.fillStyle = c.color; rr(ctx, px + 12, y + 12, pw - 24, 86, 12); ctx.fill();
  drawUnitGlyph(ctx, u, px + 52, y + 55, 30);
  text(ctx, u.name + ' · ' + c.name, px + 96, y + 38, 24, '#fff', true);
  text(ctx, c.role + (u.side === 'foe' ? ' · enemy' : ' · banner knight'), px + 96, y + 64, 15, '#ffffffdd');
  const t = terrainAt(state.grid, u.x, u.y);
  text(ctx, '♥ ' + u.hp + '/' + u.maxHp + '  ⚔ ATK ' + c.atk + '  🛡 DEF ' + c.def +
    '  👢 MOVE ' + c.move + '  ◎ RNG ' + c.rangeMin + '-' + (c.rangeMax + t.rangeBonus) +
    '  AP ' + u.ap + '/' + u.maxAp, px + 96, y + 86, 15, '#fff', true);
  text(ctx, 'On ' + t.name + (t.cover ? ' (+' + t.cover + '% cover)' : '') +
    (u.intent && u.side === 'foe' ? ' · Intent: ' + u.intent.label : ''), px + pw - 24, y + 38, 15, '#ffe29a', true, 'right');
  return y + 110;
}

function drawDamagePreview(state, ctx, px, y, pw) {
  const p = state.preview;
  const sel = state.units.find((u) => u.id === state.selectedId);
  const target = state.units.find((u) => u.id === state.targetId);
  ctx.fillStyle = '#fff7ed'; rr(ctx, px + 12, y + 6, pw - 24, 196, 12); ctx.fill();
  ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '◎ Damage preview — ' + sel.name + ' → ' + target.name, px + 26, y + 30, 19, '#7a1f2b', true);
  text(ctx, p.hit + '% hit', px + 26, y + 66, 34, p.hit >= 75 ? '#15803d' : p.hit >= 50 ? '#d97706' : '#dc2626', true);
  text(ctx, p.damage + ' dmg' + (p.lethal ? '  ☠ LETHAL' : ''), px + 190, y + 66, 30, INK, true);
  text(ctx, 'crit ' + p.critChance + '% → ' + p.critDamage, px + 360, y + 66, 16, '#7e22ce', true);
  let ly = y + 98;
  for (const [label, val] of p.lines) {
    text(ctx, label, px + 26, ly, 15, '#41566b');
    text(ctx, (val >= 0 ? '+' : '') + val + '%', px + 300, ly, 15, val >= 0 ? '#15803d' : '#dc2626', true, 'right');
    ly += 20;
  }
  if (p.counter) {
    text(ctx, '⚠ Counterattack: ' + p.counter.hit + '% for ' + p.counter.damage + ' dmg' +
      (p.counter.lethal ? ' — WOULD KILL ' + sel.name + '!' : ''), px + 26, ly + 4, 16, '#b45309', true);
  } else {
    text(ctx, '✓ No counterattack — out of their range', px + 26, ly + 4, 16, '#15803d', true);
  }
  button(state, ctx, px + 26, y + 196 - 46, 220, 40, 'confirm-attack', '⚔ Attack! (Enter)', { active: true, size: 17 });
  button(state, ctx, px + 262, y + 196 - 46, 150, 40, 'cancel', 'Cancel (Esc)', { size: 16 });
  return y + 212;
}

function drawAbilities(state, ctx, u, px, y, pw) {
  text(ctx, '✦ Abilities — Mark→Volley · Shove→Blast · Rally→charge', px + 24, y + 22, 15.5, INK, true);
  let ay = y + 40;
  classOf(u).abilities.forEach((id, i) => {
    const a = ABILITIES[id];
    const ready = abilityReady(u, id) && state.phase === 'party';
    const cd = u.cooldowns[id] || 0;
    const x = px + 12 + i * ((pw - 24) / 2);
    const w = (pw - 36) / 2;
    ctx.fillStyle = state.abilityMode === id ? '#f3e8ff' : '#ffffff';
    rr(ctx, x, ay, w, 86, 11); ctx.fill();
    ctx.strokeStyle = state.abilityMode === id ? '#7e22ce' : INK;
    ctx.lineWidth = state.abilityMode === id ? 3.5 : 2; ctx.stroke();
    text(ctx, a.name, x + 14, ay + 20, 18, INK, true);
    text(ctx, a.ap + ' AP' + (cd ? ' · CD ' + cd : ' · ready'), x + w - 14, ay + 20, 14, cd ? '#dc2626' : '#15803d', true, 'right');
    wrap(ctx, a.desc, x + 14, ay + 44, w - 28, 13.5, 17);
    if (ready) state.buttons.push({ x, y: ay, w, h: 86, id: 'ability:' + id });
    else if (state.phase === 'party') text(ctx, cd ? '⏳ cooling down' : 'needs AP', x + 14, ay + 74, 13, '#dc2626', true);
  });
  ay += 98;
  // terrain legend mini
  text(ctx, 'Terrain: 🌲 Forest +20% cover · ▲ Hill +1 range · ★ Fort +30% cover', px + 24, ay + 12, 14.5, '#41566b');
  text(ctx, 'Enemy bubbles show next move. Red wash = danger zone (toggle ⚠).', px + 24, ay + 34, 14.5, '#41566b');
  return ay + 48;
}

function drawLegend(state, ctx, px, y, pw) {
  text(ctx, 'How to play', px + 24, y + 28, 20, INK, true);
  const lines = [
    '1. Click a banner knight (or Tab to cycle).',
    '2. Blue tiles = movement (number = terrain cost).',
    '3. Red tiles = attack range from here.',
    '4. Click a foe to see the damage preview,',
    '    then Attack / Enter to confirm.',
    '5. Abilities cost AP and have cooldowns.',
    '6. Watch enemy intent bubbles — plan around them!',
    'Win: ' + state.mission.objective + '.',
  ];
  lines.forEach((l, i) => text(ctx, l, px + 24, y + 58 + i * 23, 16, '#33475c'));
  return y + 58 + lines.length * 23;
}

function drawEndScreen(state, ctx) {
  ctx.fillStyle = 'rgba(20,32,24,0.72)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const win = state.screen === 'victory';
  ctx.fillStyle = PAPER; rr(ctx, 340, 150, 600, 420, 20); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, win ? '🏆 VICTORY!' : '💀 DEFEAT', 640, 215, 54, win ? '#14532d' : '#7a1f2b', true, 'center');
  if (win) {
    const stars = starsFor(state);
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), 640, 278, 56, '#e0a81c', true, 'center');
  }
  const lost = state.units.filter((u) => u.side === 'party' && !u.alive).length;
  const foesDown = state.units.filter((u) => u.side === 'foe' && !u.alive).length;
  text(ctx, state.mission.title, 640, 330, 22, INK, true, 'center');
  text(ctx, 'Objective: ' + state.mission.objective, 640, 364, 18, '#41566b', false, 'center');
  text(ctx, 'Turns used: ' + state.turn + '/' + state.mission.turnLimit +
    '   ·   Knights lost: ' + lost + '   ·   Raiders defeated: ' + foesDown, 640, 398, 18, INK, true, 'center');
  text(ctx, win ? 'The banner still flies over the tide-lands.' : 'The banner falls... rally and try again, commander.', 640, 432, 17, '#41566b', false, 'center');
  const hasNext = win && state.missionIndex < MISSIONS.length - 1;
  if (hasNext) button(state, ctx, 420, 466, 200, 48, 'next-mission', '▶ Next mission', { active: true, size: 18 });
  button(state, ctx, hasNext ? 640 : 470, 466, 200, 48, 'retry', win ? '↻ Replay' : '↻ Try again', { size: 18 });
  button(state, ctx, 540, 524, 200, 42, 'missions', 'Mission select', { size: 16 });
}

export { key };
