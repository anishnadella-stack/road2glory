'use strict';
const IN = {
  down: {}, pr: {}, rl: {}, active: false,
  BLOCK: ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'],
  init() {
    addEventListener('keydown', (e) => {
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (!this.down[e.code]) this.pr[e.code] = true;
      this.down[e.code] = true;
      if (this.active && this.BLOCK.includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => { this.down[e.code] = false; this.rl[e.code] = true; });
    addEventListener('blur', () => { this.down = {}; this.tReleaseAll(); });
    if (typeof navigator !== 'undefined' && navigator.getGamepads) { addEventListener('gamepadconnected', () => { if (!this._padLoop) { this._padLoop = true; this.padLoop(); } }); }
  },
  d(c) { return !!this.down[c] || !!this.padDown[c] || !!this.tDown[c]; },
  // ---------------------------------------------------------------- v38 touch (TOUCH drives the same key codes, like the pad)
  // a code held by any touch source counts once; the last finger to lift releases it. press()/release() are idempotent per
  // source id, so a cancelled or re-captured pointer can never leave a key stuck down.
  tDown: {}, tSrc: {},
  tPress(c, src) { const m = this.tSrc[c] || (this.tSrc[c] = new Set()); if (m.has(src)) return; m.add(src); if (!this.tDown[c]) { this.tDown[c] = true; if (!this.down[c] && !this.padDown[c]) this.pr[c] = true; } },
  tRelease(c, src) { const m = this.tSrc[c]; if (!m || !m.delete(src) || m.size) return; this.tDown[c] = false; if (!this.down[c] && !this.padDown[c]) this.rl[c] = true; },
  tReleaseSrc(src) { for (const c in this.tSrc) if (this.tSrc[c].has(src)) this.tRelease(c, src); },
  tReleaseAll() { for (const c in this.tSrc) for (const s of [...this.tSrc[c]]) this.tRelease(c, s); },
  tTap(c) { if (!this.down[c] && !this.padDown[c] && !this.tDown[c]) { this.pr[c] = true; this.rl[c] = true; } },   // a one-shot press (menus, pause)
  // every code currently held by keyboard, pad or touch (1v1 guests send this, so pad and touch work online too)
  held() { const o = []; for (const m of [this.down, this.padDown, this.tDown]) for (const k in m) if (m[k] && !o.includes(k)) o.push(k); return o; }, p(c) { return !!this.pr[c]; }, r(c) { return !!this.rl[c]; },
  // ---------------------------------------------------------------- v34 controller (Gamepad API, standard mapping)
  // The pad drives the same key codes the game already reads, so every mode gets it with no per-mode code and the keyboard
  // keeps working alongside. Left stick / d-pad move; RT sprint; A snap / dive / hurdle (Space); B spin / strip (R);
  // X stiff arm (F); Y call for the ball (B); RB lateral (Z); LT protect the ball (X); hold LB + A/B/X/Y/RB = receivers 1–5;
  // L3 throw away (G); R3 switch defender (Tab); Back camera (O); Start pause (Esc). Menus stay mouse / keyboard.
  padDown: {}, padOn: false,
  PAD: { 7: 'ShiftLeft', 0: 'Space', 1: 'KeyR', 2: 'KeyF', 3: 'KeyB', 5: 'KeyZ', 6: 'KeyX', 10: 'KeyG', 11: 'Tab', 8: 'KeyO', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' },
  PADRECV: { 0: 'Digit1', 1: 'Digit2', 2: 'Digit3', 3: 'Digit4', 5: 'Digit5' },
  padPoll() {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null, gp = pads && [...pads].find((g) => g && g.connected);
    const want = {};
    if (gp) {
      const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5)), ax = gp.axes || [], dz = 0.35, recv = b(4);
      if ((ax[0] || 0) < -dz) want.KeyA = 1; if ((ax[0] || 0) > dz) want.KeyD = 1; if ((ax[1] || 0) < -dz) want.KeyW = 1; if ((ax[1] || 0) > dz) want.KeyS = 1;
      for (const i in this.PAD) if (b(+i) && !(recv && this.PADRECV[i])) want[this.PAD[i]] = 1;
      if (recv) for (const i in this.PADRECV) if (b(+i)) want[this.PADRECV[i]] = 1;
      if (!this.padOn) { this.padOn = true; if (typeof UI !== 'undefined' && UI.toast) UI.toast('🎮 Controller connected'); }
    }
    for (const c in want) if (!this.padDown[c]) { this.padDown[c] = true; if (!this.down[c]) this.pr[c] = true; }
    for (const c in this.padDown) if (this.padDown[c] && !want[c]) { this.padDown[c] = false; if (!this.down[c]) this.rl[c] = true; }
  },
  padLoop() { const loop = () => { try { this.padPoll(); } catch (e) { } requestAnimationFrame(loop); }; requestAnimationFrame(loop); },
  flush() { this.pr = {}; this.rl = {}; },
};
