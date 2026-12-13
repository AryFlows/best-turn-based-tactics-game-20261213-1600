// Input: mouse clicks/hover on the canvas and keyboard shortcuts
// (Tab cycle unit, Enter confirm attack, Esc cancel, E end turn,
// arrows move the cursor, Space select, D danger zone, M mute).
import { VIEW } from './render-battlefield-hud.js';
import { COLS, ROWS } from './grid-terrain-cover.js';

export function canvasPos(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.w,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.h,
  };
}

export function tileAt(pos) {
  const x = Math.floor((pos.x - VIEW.bx) / VIEW.tile);
  const y = Math.floor((pos.y - VIEW.by) / VIEW.tile);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

export function attachInput(canvas, state, handlers) {
  canvas.addEventListener('mousemove', (event) => {
    state.mouse = canvasPos(canvas, event);
    handlers.onHover(tileAt(state.mouse));
  });
  canvas.addEventListener('click', (event) => {
    const pos = canvasPos(canvas, event);
    state.mouse = pos;
    const btn = state.buttons.find((b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
    if (btn) { handlers.onButton(btn.id); return; }
    const tile = tileAt(pos);
    if (tile) handlers.onTile(tile.x, tile.y);
  });
  window.addEventListener('keydown', (event) => {
    const k = event.key;
    if (k === 'Tab') { event.preventDefault(); handlers.onCycle(); }
    else if (k === 'Enter') handlers.onConfirm();
    else if (k === 'Escape') handlers.onCancel();
    else if (k === 'e' || k === 'E') handlers.onButton('end-turn');
    else if (k === 'd' || k === 'D') handlers.onButton('danger');
    else if (k === 'm' || k === 'M') handlers.onButton('sound');
    else if (k === ' ') { event.preventDefault(); if (state.hover) handlers.onTile(state.hover.x, state.hover.y); }
    else if (k.startsWith('Arrow')) {
      event.preventDefault();
      const h = state.hover || { x: 0, y: 0 };
      const dx = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
      const dy = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
      handlers.onHover({
        x: Math.max(0, Math.min(COLS - 1, h.x + dx)),
        y: Math.max(0, Math.min(ROWS - 1, h.y + dy)),
      });
    }
  });
}
