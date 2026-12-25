'use strict';
// Small shared helpers
const GAME_VERSION = 'v39';   // shown on the title screen; bump with every pushed update
const U = {
  clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp: (a, b, t) => a + (b - a) * t,
  rand: (a = 0, b = 1) => a + Math.random() * (b - a),
  randi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  chance: (p) => Math.random() < p,
  hyp: (x, y) => Math.hypot(x, y),
  dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  unit(x, y) { const l = Math.hypot(x, y); return l < 1e-6 ? [0, 0] : [x / l, y / l]; },
  gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },
  sig: (x) => 1 / (1 + Math.exp(-x)),
  // rating (40..99) -> 0..1
  nr: (r) => U.clamp(((r == null ? 60 : r) - 40) / 59, 0, 1),
  esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  stars(n) { let s = ''; for (let i = 1; i <= 5; i++) s += i <= n ? '★' : '☆'; return s; },
  ord(n) { return ['1st', '2nd', '3rd', '4th'][n - 1] || n + 'th'; },
  clock(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); },
  deepCopy: (o) => JSON.parse(JSON.stringify(o)),
};
