// Load the whole game (everything index.html loads, minus vendor libraries and the boot script) into a Node vm with a
// do-nothing DOM, so headless tests can drive career / franchise / 1v1 logic exactly as the browser would.
// Rendering, audio and network calls hit inert stubs. Usage: const ctx = require('../../lib/game').load({ seed: 7 });
const fs = require('fs'), path = require('path'), vm = require('vm');
const { ROOT, JS } = require('./paths');
function stub(name) {   // an object every property / call of which returns another stub (and is falsy-safe for common checks)
  const f = function () { return P; };
  const P = new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'length') return 0; if (k === 'style' || k === 'dataset') return t[k] || (t[k] = {});
      if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains() { return false; } };
      if (k === 'then') return undefined;
      if (k in t) return t[k];
      return P;
    },
    set(t, k, v) { t[k] = v; return true; },
    apply() { return P; }, construct() { return P; },
  });
  return P;
}
function seeded(seed) {
  const M = Object.create(Math); let a = seed >>> 0;
  M.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  M.reseed = (n) => { a = n >>> 0; }; return M;
}
function load(opts) {
  opts = opts || {};
  const html = fs.readFileSync(path.join(ROOT, fs.existsSync(path.join(ROOT, 'js')) ? 'index.html' : 'index.html'), 'utf8');
  const files = [...html.matchAll(/<script src="(?:js\/)?([^"]+)"/g)].map((m) => m[1]).filter((f) => !/vendor\/|firebase|three|GLTF|main\.js/.test(f));
  const store = {};
  const el = () => stub('el');
  const document = { createElement: el, getElementById: el, querySelector: el, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, body: stub('body'), head: stub('head'), documentElement: stub('html'), hidden: false };
  const MM = opts.seed != null ? seeded(opts.seed) : Math;
  const ctx = {
    console: opts.quiet ? { log() {}, warn() {}, error() {}, info() {} } : console, Math: MM, JSON, Object, Array, Set, Map, WeakMap, Date, Promise, Symbol, Proxy, Reflect, Error, TypeError, RegExp, String, Number, Boolean, Intl, isFinite, isNaN, parseInt, parseFloat,
    Float32Array, Float64Array, Uint8Array, Uint16Array, Int16Array, Int32Array, Uint32Array, ArrayBuffer, DataView, TextEncoder, TextDecoder, atob: (s) => Buffer.from(s, 'base64').toString('binary'), btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, queueMicrotask,
    performance: { now: () => Date.now() }, document, navigator: { userAgent: 'node', clipboard: { writeText() {} } }, location: { protocol: 'file:', search: '', hostname: 'localhost', href: 'file:///' },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, fetch: () => Promise.reject(new Error('offline')), addEventListener() {}, removeEventListener() {}, innerWidth: 1280, scrollTo() {}, alert() {}, confirm: () => true, open() {}, getComputedStyle: () => stub('cs'), matchMedia: () => ({ matches: false, addEventListener() {} }), innerHeight: 720, devicePixelRatio: 1,
    firebase: stub('firebase'), THREE: stub('THREE'), AudioContext: undefined, BroadcastChannel: undefined, RTCPeerConnection: undefined, Image: function () { return stub('img'); }, CompressionStream: undefined,
    reseed: (n) => MM.reseed && MM.reseed(n),
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) {
    const src = fs.readFileSync(path.join(JS, f), 'utf8').replace(/^'use strict';/, '').replace(/^const (\w+) =/gm, 'var $1 =').replace(/^let (\w+) =/gm, 'var $1 =');
    try { vm.runInContext(src, ctx, { filename: f }); } catch (e) { if (!opts.lenient) throw new Error(f + ': ' + e.message); }
  }
  return ctx;
}
module.exports = { load };
