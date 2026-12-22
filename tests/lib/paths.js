// Where the game's scripts live: js/ in the source layout, the repo root in the flat GitHub Pages layout.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const JS = process.env.RTG_JS || (fs.existsSync(path.join(ROOT, 'js', 'engine.js')) ? path.join(ROOT, 'js') : ROOT);   // RTG_JS=<dir> runs a test against another build (A/B)
// load game files into a vm context the way the browser would (top-level consts become context globals)
// a seeded Math for deterministic tests: load(files, { seed: 7 }); ctx.reseed(n) restarts the stream
function seededMath(seed) {
  const M = Object.create(Math); let a = seed >>> 0;
  M.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  M.reseed = (n) => { a = n >>> 0; };
  return M;
}
function load(files, extra) {
  const vm = require('vm'); extra = extra || {};
  const MM = extra.seed != null ? seededMath(extra.seed) : Math; delete extra.seed;
  const ctx = Object.assign({ console, Math: MM, reseed: (n) => MM.reseed && MM.reseed(n), JSON, Object, Array, Set, Map, Date, Float32Array, Uint8Array, Int16Array, Promise, setTimeout, clearTimeout }, extra || {});
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(JS, f + '.js'), 'utf8').replace(/^'use strict';/, '').replace(/^const (\w+) =/gm, 'var $1 ='), ctx, { filename: f });
  return ctx;
}
module.exports = { ROOT, JS, load };
