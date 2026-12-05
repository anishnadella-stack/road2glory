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
    addEventListener('blur', () => { this.down = {}; });
  },
  d(c) { return !!this.down[c]; }, p(c) { return !!this.pr[c]; }, r(c) { return !!this.rl[c]; },
  flush() { this.pr = {}; this.rl = {}; },
};
