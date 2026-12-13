// Combat log and feedback: every hit, miss (with its reason), heal and
// status tick is written to the log, and floating damage numbers plus
// particles give the same story on the board itself.
export function logLine(state, text, kind = 'info') {
  state.log.push({ text, kind, turn: state.turn });
  if (state.log.length > 60) state.log.shift();
}

export function floater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 1 });
}

export function burst(state, x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + state.rng() * 0.4;
    state.particles.push({
      x, y, vx: Math.cos(angle) * (0.02 + state.rng() * 0.05),
      vy: Math.sin(angle) * (0.02 + state.rng() * 0.05) - 0.02,
      life: 1, color,
    });
  }
}

export function tickFeedback(state, dt) {
  for (const f of state.floaters) { f.life -= dt * 0.7; f.y -= dt * 0.55; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const p of state.particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.002; p.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 2.2);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 3);
}

// Tiny WebAudio bleeps, created on first user gesture; mutable.
let audioCtx = null;
export function beep(state, freq, dur = 0.09, type = 'square') {
  if (state.muted) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch (e) { /* audio is optional polish */ }
}
