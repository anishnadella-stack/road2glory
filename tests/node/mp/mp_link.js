// 1v1 reliability (MPLINK + mp.js) with two real game instances wired through a fake network we control:
// version handshake, interruption → pause → resync, duplicate / stale messages, rejoin mid-game, host loss, lag.
const { load } = require('../../lib/game');
let pass = 0, fail = 0; const T = (ok, name) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); ok ? pass++ : fail++; };
let NOW = 1000; const timers = [];
function rig(ctx) {   // simulated clock and timers inside a game instance
  ctx.performance = { now: () => NOW };
  ctx.setTimeout = (f, ms) => { const t = { at: NOW + (ms || 0), f, id: Math.random() }; timers.push(t); return t.id; };
  ctx.clearTimeout = (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); };
  ctx.setInterval = () => 0; ctx.clearInterval = () => {};
  const M = ctx.MP; M.toasts = []; ctx.UI.toast = (s) => M.toasts.push(s); ctx.UI.modal = (h) => { M.modal = h; };
  M.enterGame = function () { this.inGame = true; }; M.onState = function () { this.states = (this.states || 0) + 1; };
  M.guestStart = function (setup, G) { this.G = G; this.S = ctx.createPlay(setup); this.S.mirror = true; this.starts = (this.starts || 0) + 1; };
  M.showResult = function (R, cb) { this.results = (this.results || 0) + 1; }; M.teamPick = function () { this.pickShown = true; this.picked = (this.picked || 0) + 1; };
  M.leave = function () { this.ended = true; this.left = true; }; M.renderBug = () => {}; M.toastAll = () => {};
  return ctx;
}
function wire(H, G) {   // a pair of transports with a switch to cut the line, and a log of everything sent
  const net = { up: true, q: [], sent: [] };
  const mk = (from, to) => ({ kind: 'local', send: (o) => { net.sent.push([from, o.t]); if (net.up) net.q.push([to, JSON.parse(JSON.stringify(o))]); }, bin: (a) => { if (net.up) net.q.push([to, null, Float32Array.from(a)]); }, close() {} });
  H.MP.T = mk('H', G); G.MP.T = mk('G', H); net.flush = () => { let n = 0; while (net.q.length && n++ < 500) { const [to, m, b] = net.q.shift(); if (b) to.MP.onBin(b); else to.MP.onMsg(m); } };
  return net;
}
function pump(ms, net, ...cs) { const end = NOW + ms; while (NOW < end) { NOW += 250; for (const c of cs) if (NOW % 1000 < 250) c.MP.beat(NOW); net.flush(); timers.sort((a, b) => a.at - b.at); while (timers.length && timers[0].at <= NOW) timers.shift().f(); } }
function pair(hostCtx, guestCtx) {
  hostCtx.MP.role = 'host'; guestCtx.MP.role = 'guest'; for (const c of [hostCtx, guestCtx]) { c.MP.link = {}; c.MP.ended = false; c.MP.mon = c.MPLINK.monitor(NOW); }
  const net = wire(hostCtx, guestCtx); return net;
}
const mkGame = (ctx) => ({ level: 'college', qlen: 300, teams: { A: { abbr: 'AAA', c1: '#f00', c2: '#fff', off: 80, def: 80, st: 75 }, B: { abbr: 'BBB', c1: '#00f', c2: '#fff', off: 80, def: 80, st: 75 } }, score: { A: 7, B: 3 }, q: 2, clock: 200, poss: 'A', ballOn: 40, down: 2, toGo: 6, mark: 46, hashY: 0, to: { A: 3, B: 2 }, phase: 'call', kicking: 'B', openRecv: 'A', clockRunning: false, kickFrom: 35, tb: 25, stats: { A: {}, B: {}, inj: [] }, inj: [], log: [], use: { A: {}, B: {} }, playN: 5, ot: 0, warned: {}, chew: true, burnPending: false, flow: ctx.GAMEFLOW.create('college') });
// ---------- 1. version handshake
{ const h = rig(load({ seed: 1, quiet: true })), g = rig(load({ seed: 2, quiet: true })); g.MPLINK.SIM = 'v33'; const net = pair(h, g);
  g.MP.T.send({ t: 'hello', ver: g.MPLINK.ver() }); net.flush();
  T(!h.MP.picked && !h.MP.paired && g.MP.modal && /VERSIONS DON/.test(g.MP.modal), 'mismatched simulation version: host refuses, guest is told to reload, no team pick');
  T(/reload/i.test(g.MP.modal), 'the message says how to fix it (reload)'); }
{ const h = rig(load({ seed: 1, quiet: true })), g = rig(load({ seed: 2, quiet: true })); const net = pair(h, g);
  g.MP.T.send({ t: 'hello' }); net.flush(); T(!h.MP.picked && g.MP.modal, 'an old client (no version in its hello) is refused'); }
{ const h = rig(load({ seed: 1, quiet: true })), g = rig(load({ seed: 2, quiet: true })); const net = pair(h, g);
  h.MP.T.send({ t: 'welcome', level: 'college', qlen: 300, bal: 'standard' }); net.flush(); T(!!g.MP.modal && !g.MP.picked, 'a v34 guest refuses an old host (welcome without a version)'); }
// ---------- 2. paired game; interruption → host pauses → recovery → full resync
const h = rig(load({ seed: 1, quiet: true })), g = rig(load({ seed: 2, quiet: true })); let net = pair(h, g);
g.MP.T.send({ t: 'hello', ver: g.MPLINK.ver() }); net.flush();
T(h.MP.paired && h.MP.picked === 1 && g.MP.welcomed, 'same versions: paired, team pick shown');
h.MP.G = mkGame(h); h.MP.inGame = true; h.MP.push(); net.flush(); T(g.MP.inGame && JSON.stringify(g.MP.G) === JSON.stringify(h.MP.G), 'guest mirrors the host game record');
pump(3000, net, h, g); T(h.MP.mon.state === 'ok' && g.MP.mon.state === 'ok' && !h.MP.netPaused, 'heartbeat: both sides ok');
net.up = false; pump(2600, net, h, g); T(!h.MP.netPaused && ['lag', 'ok'].includes(h.MP.mon.state), 'a 2.6 s gap is latency, not a disconnect (no pause)');
pump(2500, net, h, g); T(h.MP.netPaused && h.MP.mon.state === 'interrupted' && g.MP.mon.state === 'interrupted', 'after 4 s silence: interrupted on both sides, host pauses the match');
h.MP.G.score.A = 14; h.MP.G.log.push('score while the guest was away (must reach the guest by resync)');
h.MP.push(); T(g.MP.G.score.A === 7, 'messages sent during the outage are lost');
const resyncsBefore = net.sent.filter((x) => x[1] === 'resync').length;
net.up = true; for (let i = 0; i < 16 && net.sent.filter((x) => x[1] === 'resync').length === resyncsBefore; i++) pump(250, net, h, g);
T(net.sent.filter((x) => x[1] === 'resync').length > resyncsBefore && JSON.stringify(g.MP.G) === JSON.stringify(h.MP.G), 'reconnect: the host sends a full snapshot, the guest matches it exactly');
T(h.MP.netPaused, 'still paused during the resume countdown'); pump(1600, net, h, g); T(!h.MP.netPaused, 'play resumes after the countdown');
// ---------- 3. duplicates and stale messages
{ const L = h.MP.link, m = h.MPLINK.stamp(L, { t: 'result', R: { desc: 'X' }, G: h.MP.G }); const before = g.MP.results || 0;
  h.MP.T.send(m); h.MP.T.send(m); net.flush(); T((g.MP.results || 0) - before === 1, 'a duplicated result is shown / applied once');
  const old = JSON.parse(JSON.stringify(m)); old.sq = m.sq - 5; old.G = Object.assign({}, h.MP.G, { score: { A: 0, B: 0 } }); h.MP.T.send(old); net.flush();
  T(g.MP.G.score.A === h.MP.G.score.A, 'a stale (older) state message is ignored'); }
{ let calls = 0; const orig = h.MP.choice; h.MP.choice = () => { calls++; }; const c = { t: 'choice', c: { k: 'play', id: 'x' }, id: 99 };
  g.MP.T.send(c); g.MP.T.send(c); net.flush(); h.MP.choice = orig; T(calls === 1, 'a resent guest decision is applied once'); }
// ---------- 4. interruption during a live play: the snapshot carries the play
{ const P = h.PLAYS[0]; h.MP.G.phase = 'call'; h.MP.launch = h.MP.launch; h.MP.runHost = () => {}; h.MP.launch('scrimmage', P, 'C3', 'LB2');
  const NOIN = { d: () => false, p: () => false, r: () => false }; for (let i = 0; i < 90; i++) h.stepPlay(h.MP.S, 1 / 120, NOIN);
  net.up = false; pump(5000, net, h, g); T(h.MP.netPaused, 'live play: host pauses'); const startsBefore = g.MP.starts || 0;
  net.up = true; for (let i = 0; i < 16 && (g.MP.starts || 0) === startsBefore; i++) pump(250, net, h, g);
  T((g.MP.starts || 0) > startsBefore && g.MP.frame && g.MP.frame.length === h.MP.encode(h.MP.S).length, 'live play resync: the guest rebuilds the play and gets the current frame');
  pump(1600, net, h, g); }
// ---------- 5. rejoin: the guest reloads and comes back with the same code
{ const g2 = rig(load({ seed: 3, quiet: true })); g2.MP.role = 'guest'; g2.MP.link = {}; g2.MP.mon = g2.MPLINK.monitor(NOW); const net2 = wire(h, g2);
  g2.MP.T.send({ t: 'hello', ver: g2.MPLINK.ver() }); net2.flush();
  T(g2.MP.inGame && JSON.stringify(g2.MP.G) === JSON.stringify(h.MP.G) && !g2.MP.picked, 'a guest that rejoins mid-game gets the current game (no team pick)');
  // ---------- 6. the host disappears for good
  net2.up = false; pump(46000, net2, g2); T(g2.MP.left && g2.MP.toasts.some((t) => /host disconnected/i.test(t)), 'host gone 45 s: the guest is told the game cannot continue (no fake host migration)'); }
// ---------- 7. pure monitor checks
{ const L = h.MPLINK, M = L.monitor(0); L.pong(M, L.ping(M, 0).n, 700); T(L.tick(M, 800).state === 'lag', 'slow round trip (700 ms) → lag'); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
