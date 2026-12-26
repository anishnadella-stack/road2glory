'use strict';
// =====================================================================
//  PLAY PHYSICS ENGINE
//  Units: yards, seconds. Offense always attacks +x. Goal lines at x=0 and x=100,
//  end lines (goal posts) at x=-10 and x=110. y = 0 is the middle of the field.
// =====================================================================
const PHY = { G: 10.72, DRAG: 0.0021, HALFW: 26.67, HASH: 8.89, CATCH_Z: 1.3, DT: 1 / 120, POST_HALF: 3.89, BAR: 3.33 };
const nr = U.nr;

const USER_SLOT = { QB: 'QB', HB: 'RB', WR: 'X', DE: 'DE1', LB: 'LB2', CB: 'CB1', K: 'K', P: 'P' };
const QB_KEYS = ['X', 'SL', 'TE', 'Z', 'RB']; // keys 1..5

// sound events: consumed by the match loop and sent to AUDIO
const hasAb = (p, a) => !!p.abil && (',' + p.abil + ',').includes(',' + a + ',');
// put a player on the turf in a physical posture (back / stomach / side / sit / knee); ANIM drives the matching get-up
function fall(p, pose, t, why) { if (typeof ANIM !== 'undefined') ANIM.fall(p, pose, t, why); else { p.down = true; p.downT = t; p.pose = pose; } }
function sfx(S, t, o) { (S.sfx = S.sfx || []).push(Object.assign({ t }, o)); if (S.sfx.length > 60) S.sfx.shift(); }
// seed: a roster player's identity, so the same man has the same ratings on every play (no per-play reroll)
function aiRatings(base, role, seed) {
  const R = {}, rr = seed != null && typeof APPEAR !== 'undefined' ? APPEAR.rng(seed >>> 0) : null, ri = (a, b) => rr ? a + Math.floor(rr() * (b - a + 1)) : U.randi(a, b);
  for (const k of ATTRS) R[k] = base - 10 + ri(-4, 4);
  const off = ROLE_PROFILE[role] || {};
  for (const k in off) R[k] = U.clamp(R[k] + off[k], 25, 99);
  return R;
}

function mkP(slot, role, team, x, y, R, o = {}) {
  const w = o.w || ROLE_WT[role] || 200;
  return {
    slot, role, team, x, y, z: 0, vx: 0, vy: 0, vz: 0, R, w, mass: w / 200,
    rad: 0.34 + 0.14 * U.clamp((w - 170) / 140, 0, 1),
    maxSpd: 6.3 + 3.8 * nr(R.SPD), acc: 5 + 7.5 * nr(R.ACC), agi: nr(R.AGI), str: nr(R.STR),
    stun: 0, fooled: 0, shedCD: 0, tackleCD: 0, moveCD: 0, burst: 0, stamina: o.stamina ?? 1,
    anim: Math.random() * 6, face: team === 'O' ? [1, 0] : [-1, 0], isUser: !!o.user, num: o.num ?? U.randi(2, 99),
    route: null, ri: 0, assign: null, down: false, downT: 0, move: null, moveT: 0, hist: [], col: o.col, col2: o.col2,
    abil: o.abil || '', eng: null, startX: x, startY: y, reactAt: 0, inAir: false, uni: o.uni, hin: o.hin, name: o.name || (typeof NAME_LAST !== 'undefined' ? U.pick(NAME_LAST) : ''), ap: o.ap, pid: o.pid, lefty: !!o.lefty,   // v52: the throwing hand reaches the player (presentation only: arm poses, ball hand)
  };
}

// --------------------------------------------------------------------
//  Setup
//  setup = { kind:'scrimmage'|'fg'|'pat'|'kickoff', los, hashY, play, defCall,
//            user:{pos, R, abil, num, stamina}, offR, defR, offCol:[c1,c2], defCol:[c1,c2],
//            userSide:'O'|'D', firstDownX, wind:{x,y}, diff }
// --------------------------------------------------------------------
// mirror a play left/right: formation, run hole, pullers, bootleg side (routes follow the receiver's side automatically)
function flipPlay(p) {
  if (!p || !p.flip || p._flipped) return p;
  const sw = { LG: 'RG', RG: 'LG', LT: 'RT', RT: 'LT' };
  return Object.assign({}, p, { _flipped: true, hole: p.hole != null ? -p.hole : p.hole, pull: p.pull ? p.pull.map((s) => sw[s] || s) : p.pull });
}
function createPlay(setup) {
  if (setup.play && setup.play.flip) setup = Object.assign({}, setup, { play: flipPlay(setup.play) });
  const S = {
    setup, kind: setup.kind, los: setup.los, by: setup.hashY || 0, t: 0, phase: 'pre', P: [], engs: [],
    ball: { st: 'held', x: 0, y: 0, z: 0.5, vx: 0, vy: 0, vz: 0, spin: 0, holder: null },
    carrier: null, pass: null, thrown: false, runPhase: false, over: false, deadT: 0, result: null,
    userSlot: setup.userSlot || USER_SLOT[setup.user.pos], user: null, ev: { tackler: null, assists: [], broken: 0, pressure: false, shed: false, offside: false, fumbleBy: null },
    play: setup.play || { type: 'kick', routes: {} }, msgs: [], camDir: setup.userSide === 'O' ? 1 : -1, snapAt: 1.6 + Math.random() * 0.9, kick: null, qbCharge: null,
    userCatch: null, userDef: null, wind: setup.wind || { x: 0, y: 0 }, diff: setup.diff || { ai: 0, user: 0 },
  };
  if (S.kind === 'scrimmage') buildScrimmage(S); else if (S.kind === 'kickoff') buildKickoff(S); else if (S.kind === 'punt') ST.build(S); else buildFG(S);
  S.user = S.P.find((p) => p.isUser) || null;
  S.deUser = !!(S.user && S.user.role === 'DE' && S.user.team === 'D' && S.kind === 'scrimmage');
  if (S.deUser) { const hs = diffHs(S); S.user.maxSpd *= 1 + 0.08 * (1 - 0.6 * hs); S.user.acc *= 1 + 0.12 * (1 - 0.6 * hs); }   // the user-DE helper fades on higher difficulty
  if (setup.mp) { // head-to-head: one controller on each side of the ball
    const cpu = setup.mp.cpu;   // 1 v CPU: the computer's side has no human man (its QB / kicker / defender runs on AI)
    if (S.user) { if (cpu && setup.mp.off === cpu) { S.user.isUser = false; S.user = null; } else { S.user.ctl = setup.mp.off; S.user.camDir = 1; } }
    const want = S.kind === 'scrimmage' ? setup.mp.defSlot : S.kind === 'kickoff' ? (setup.onside ? (setup.onside.dir > 0 ? 'FL2' : 'FL1') : 'KR') : S.kind === 'punt' ? 'PR' : setup.mp.defSlot || 'R0';
    const d = want && (!cpu || setup.mp.def !== cpu) && (S.P.find((p) => p.team === 'D' && p.slot === want) || S.P.find((p) => p.team === 'D' && p.role === 'LB') || (!S.user ? S.P.find((p) => p.team === 'D') : null));
    if (d) { d.isUser = true; d.ctl = setup.mp.def; d.camDir = -1; if (S.user) S.user2 = d; else { S.user = d; S.deUser = d.role === 'DE' && S.kind === 'scrimmage'; } if (d.role === 'DE') { d.maxSpd *= 1.05; d.acc *= 1.08; } }
  }
  return S;
}

function addP(S, slot, role, team, x, y, base, o = {}) {
  const isUser = S.userSlot === slot && ((S.setup.userSide === team) || (S.kind !== 'scrimmage' && team === 'O'));
  let R;
  if (isUser) {
    R = Object.assign({}, S.setup.user.R);
    for (const k of ATTRS) if (R[k] == null) R[k] = 60;
    const b = S.diff.user || 0; if (b) for (const k of ATTRS) R[k] = U.clamp(R[k] + b, 25, 99);
  } else { const rr = rosterFor(S, team, slot, false); R = rr.R ? Object.assign({}, rr.R) : aiRatings(base + (team === S.setup.userSide ? 0 : (S.diff.ai || 0)), role, rr.ap); if (rr.R && team !== S.setup.userSide && S.diff.ai) for (const k of ATTRS) R[k] = U.clamp(R[k] + S.diff.ai, 25, 99); }
  if (S.setup.mom && typeof MOMENTUM !== 'undefined') MOMENTUM.apply(R, team === 'O' ? S.setup.mom : -S.setup.mom);   // hidden momentum: a composure nudge, never speed
  const cols = team === 'O' ? S.setup.offCol : S.setup.defCol;
  const p = mkP(slot, role, team, x, U.clamp(y, -PHY.HALFW + 1, PHY.HALFW - 1), R, Object.assign({
    user: isUser, col: cols[0], col2: cols[1], num: isUser ? S.setup.user.num : undefined, name: isUser ? S.setup.user.last : undefined,
    abil: isUser ? S.setup.user.abil : '', stamina: isUser ? S.setup.user.stamina : 1, w: isUser ? S.setup.user.w : (ROLE_WT[role] || 200) + U.randi(-12, 16),
    uni: team === 'O' ? S.setup.offUni : S.setup.defUni, hin: isUser ? (S.setup.user.hin || 73) : ({ QB: 74, RB: 70, WR: 72, TE: 77, OL: 77, DL: 76, DE: 76, LB: 73, CB: 71, S: 72, K: 72 }[role] || 73) + U.randi(-2, 2),
  }, o, (({ R: _r, ...rest }) => rest)(rosterFor(S, team, slot, isUser)), isUser ? { num: S.setup.user.num, name: S.setup.user.last, ap: S.setup.user.ap, pid: S.setup.user.pid, lefty: !!S.setup.user.lefty } : {}));
  S.P.push(p); return p;
}
// real roster names & numbers by slot (setup.rosters.O / .D are { slot: {name, num} })
// v52: throwing hand (presentation only — 3D arm poses and the ball hand). Left-handed passers on the current rosters;
// everyone else throws right-handed. A created player's hand comes from his look (match.js).
const LEFTY_QB = new Set(['tua tagovailoa', 'michael penix', 'dillon gabriel']);
function lefKey(n) { return String(n || '').toLowerCase().replace(/[.,']/g, '').replace(/\s+(jr|sr|ii|iii|iv)$/, '').trim(); }
function rosterFor(S, team, slot, isUser) {
  if (isUser || !S.setup.rosters) return {};
  // trick-play looks put the special-teams unit on the field: the punter at QB, the PP at RB, the holder at QB on a fake FG...
  const id = team === 'O' ? S.form && S.form.ident && S.form.ident[slot] : S.dform && S.dform.ident && S.dform.ident[slot];
  const side = team === 'O' ? S.setup.rosters.O : S.setup.rosters.D, r = side && ((id && side[id]) || side[slot]);
  if (!r) return {};
  const o = { name: r.name, num: r.num }; if (LEFTY_QB.has(lefKey(r.name))) o.lefty = true; if (r.ap != null) o.ap = r.ap; if (r.w) o.w = r.w; if (r.hin) o.hin = r.hin; if (r.pid) o.pid = r.pid; if (r.R) o.R = r.R;
  return o;
}
const S_get = (S, slot, team) => S.P.find((p) => p.slot === slot && (!team || p.team === team));

const EZ_BACK = 108.6; // routes stop a yard and change short of the end line (110)
// best place to get open in the end zone: far from defenders, not too far from where we are
function ezSpot(S, p) {
  if (p.ezT && S.t - p.ezT < 0.35 && p.ezSpot) return p.ezSpot;
  let best = null, bs = -1e9;
  for (let x = 101.5; x <= EZ_BACK; x += 1.8) for (let y = -PHY.HALFW + 2; y <= PHY.HALFW - 2; y += 2) {
    let md = 99; for (const d of S.P) if (d.team === 'D' && !d.down) md = Math.min(md, Math.hypot(d.x - x, d.y - y));
    const sc = Math.min(md, 8) - 0.12 * Math.hypot(x - p.x, y - p.y);
    if (sc > bs) { bs = sc; best = { x, y }; }
  }
  p.ezT = S.t; p.ezSpot = best; return best;
}
// scripted movement for trick plays / special formations: waypoints [dx from the LOS, dy] (dy mirrored to the player's side;
// players in the middle of the formation mirror with the play's flip)
function setPath(S, p, pts, flip) {
  const L = S.los, by = S.by, side = Math.abs(p.y - by) < 2 ? (flip ? -1 : 1) : Math.sign(p.y - by);
  p.route = { name: 'path', stop: true, ez: false, path: true, pts: pts.map(([dx, dy, t]) => [L + dx, U.clamp(p.y + dy * side, -PHY.HALFW + 0.8, PHY.HALFW - 0.8), t]) }; p.ri = 0;
}
function setRoute(S, p, rn) {
  const L = S.los, by = S.by;
  if (!rn || rn === 'block' || !ROUTES[rn]) { p.route = null; return; }
  const side = p.y >= by ? 1 : -1, R = ROUTES[rn];
  let ez = false;
  const pts = R.pts.map(([dx, dy]) => { let x = L + dx; if (x > EZ_BACK) { x = EZ_BACK; ez = true; } return [x, U.clamp(p.y + dy * side, -PHY.HALFW + 0.8, PHY.HALFW - 0.8)]; })
    .filter((pt, i, a) => i === 0 || Math.hypot(pt[0] - a[i - 1][0], pt[1] - a[i - 1][1]) > 0.6);
  p.route = { name: rn, stop: !!R.stop || ez, ez, pts };
  p.ri = 0;
}
function buildScrimmage(S) {
  const L = S.los, by = S.by, oR = S.setup.offR, dR = S.setup.defR, play = S.setup.play;
  const F = FORMATIONS[play.form] || FORMATIONS.GUN_TRIPS; S.form = F;
  const cy = (v) => U.clamp(v, -PHY.HALFW + 1.5, PHY.HALFW - 1.5);
  addP(S, 'C', 'OL', 'O', L - 0.6, by, oR, { num: 55 });
  addP(S, 'LG', 'OL', 'O', L - 0.7, by - 1.3, oR, { num: 66 });
  addP(S, 'RG', 'OL', 'O', L - 0.7, by + 1.3, oR, { num: 72 });
  addP(S, 'LT', 'OL', 'O', L - 0.8, by - 2.6, oR, { num: 78 });
  addP(S, 'RT', 'OL', 'O', L - 0.8, by + 2.6, oR, { num: 74 });
  addP(S, 'QB', F.qbRole || 'QB', 'O', L + F.qb, cy(by + (F.qbY || 0) * (play.flip ? -1 : 1)), oR, { num: 12 });
  const ROLE = Object.assign({ RB: 'RB', X: 'WR', Z: 'WR', SL: 'WR', TE: 'TE' }, F.roles || {});
  const NUM = { RB: 22, X: 1, Z: 5, SL: ROLE.SL === 'RB' ? 44 : ROLE.SL === 'TE' ? 86 : 9, TE: ROLE.TE === 'WR' ? 11 : 88 };
  const O = {};
  const fl = play.flip ? -1 : 1;
  for (const slot of ['TE', 'RB', 'X', 'Z', 'SL']) { const [dx, dy] = F.slots[slot]; O[slot] = addP(S, slot, ROLE[slot], 'O', L + dx, cy(by + dy * fl), oR, { num: NUM[slot] }); }
  // defense: the called front / personnel (or the automatic match-up: nickel vs 3+ WR, goal line vs 22), then the alignment
  const wr = ['X', 'Z', 'SL', 'TE'].filter((s) => ROLE[s] === 'WR').length;
  const dfId = S.setup.defForm || (F.st ? '43' : F.pers === '22' ? 'GL' : wr >= 4 ? 'DIME' : wr >= 3 ? 'NICKEL' : '43');
  const DF = DEF_FORMS[dfId] || DEF_FORMS['43']; S.dform = DF; S.dformId = dfId; S.defPers = DF.name;
  const DROLE = Object.assign({ DE1: 'DE', DT1: 'DL', DT2: 'DL', DE2: 'DE', LB1: 'LB', LB2: 'LB', LB3: 'LB', CB1: 'CB', CB2: 'CB', S1: 'S', S2: 'S' }, DF.roles || {});
  const DNUM = { DE1: 91, DT1: 95, DT2: 97, DE2: 99, LB1: 44, LB2: 40, LB3: 32, CB1: 3, CB2: 21, S1: 27, S2: 6 };
  for (const s of ['DE1', 'DT1', 'DT2', 'DE2', 'LB1', 'LB2', 'LB3', 'CB1', 'CB2', 'S1', 'S2']) addP(S, s, DROLE[s], 'D', L + 5, by, dR, { num: DNUM[s] });
  alignDefense(S, DF, O);
  for (const slot of ['X', 'Z', 'SL', 'TE', 'RB']) setRoute(S, O[slot], play.routes[slot]);
  if (play.paths) for (const slot in play.paths) { const q = S_get(S, slot, 'O'); if (q) setPath(S, q, play.paths[slot], play.flip); }
  assignDefense(S, S.setup.defCall);
  if (F.st) { stDefense(S, F.st); S.ball.holder = S_get(S, 'C', 'O'); S.ball.x = L; S.ball.y = by; S.ball.z = 0.3; return; }
  // blitz tells: pressure players creep (sometimes disguised)
  for (const p of S.P) if (p.team === 'D' && p.assign && p.assign.type === 'rush' && ['LB', 'S', 'CB'].includes(p.role) && U.chance(0.65)) { p.x = Math.min(p.x, L + 2.6); p.startX = p.x; p.blitzTell = true; }
  S.ball.holder = S_get(S, 'C', 'O'); S.ball.x = L; S.ball.y = by; S.ball.z = 0.3;
}

// vs a special-teams look the defense is in its return / block unit, not a base defense: it has to read the fake
// Alignment by front + the coach's adjustments (setup.adj): press/off corners, inside/outside leverage, safety depth,
// line slant (pinch / wide), linebacker depth. Every number here moves real players, so it changes the rep.
function alignDefense(S, DF, O) {
  const L = S.los, b = S.by, adj = S.setup.adj || {}, cy = (v) => U.clamp(v, -PHY.HALFW + 1.2, PHY.HALFW - 1.2), D = (s) => S_get(S, s, 'D');
  const put = (s, x, y) => { const p = D(s); if (p) { p.x = p.startX = x; p.y = p.startY = cy(y); } };
  const lineW = adj.line === 'pinch' ? 0.78 : adj.line === 'wide' ? 1.22 : 1, lbX = adj.lb === 'deep' ? 1.5 : adj.lb === 'tight' ? -1.2 : 0;
  const sDepth = adj.safety === 'deep' ? 15 : adj.safety === 'shallow' ? 8.5 : 12;
  const press = adj.press === 'press' ? true : adj.press === 'off' ? false : !!S.setup.press, cbX = press ? 1.2 : adj.press === 'off' ? 8 : 6;
  const lev = adj.lev === 'out' ? -1 : 1;   // +1 inside leverage (default), -1 outside
  const front = DF.front || [['DE1', -4.6], ['DT1', -1.4], ['DT2', 1.4], ['DE2', 4.8]];
  for (const [s, y] of front) put(s, L + 0.9, b + y * lineW);
  for (const [s, dx, y] of DF.lbs || [['LB1', 5, -4], ['LB2', 5.5, 0], ['LB3', 5, 5]]) put(s, L + dx + lbX, b + y);
  const slotWide = O.SL && Math.abs(O.SL.y - b) > 7, X = O.X, Z = O.Z;
  // nickel / dime backs walk out over the slot and the second inside receiver
  for (const [s, tgt] of DF.slotDB || []) { const r = O[tgt]; if (r) put(s, L + (press ? 1.4 : 4.5), r.y - Math.sign(r.y - b) * 1.2 * lev); }
  if (!DF.slotDB || !DF.slotDB.some(([s]) => s === 'LB3')) { if (slotWide && DROLEof(S, 'LB3') === 'CB') put('LB3', L + 4, O.SL.y - Math.sign(O.SL.y - b) * 1.2 * lev); }
  if (X) put('CB1', L + cbX, X.y + Math.sign(b - X.y) * 0.8 * lev);
  if (Z) put('CB2', L + cbX, Z.y + Math.sign(b - Z.y) * 0.8 * lev);
  for (const [s, dx, y] of DF.safeties || [['S1', 0, -10], ['S2', 0, 10]]) put(s, L + sDepth + dx, b * 0.5 + y);
  if (DF.extra) DF.extra(S, put, L, b, O);
  S.adjApplied = { press, lev: lev > 0 ? 'in' : 'out', sDepth, lineW, lbX };
}
function DROLEof(S, s) { const p = S_get(S, s, 'D'); return p && p.role; }
function stDefense(S, st) {
  const L = S.los, b = S.by, D = (s) => S_get(S, s, 'D'), put = (s, x, y, a) => { const p = D(s); if (!p) return; p.x = p.startX = x; p.y = p.startY = U.clamp(y, -PHY.HALFW + 1, PHY.HALFW - 1); p.assign = a; };
  const rush = { type: 'rush' }, man = (t) => ({ type: 'man', tgt: t }), zone = (dx, dy, deep) => ({ type: 'zone', x: L + dx, y: U.clamp(b + dy, -24, 24), deep: !!deep });
  if (st === 'punt') {   // punt return: six-man front, jammers on the gunners, a hold-up man, the returner deep
    put('DE1', L + 0.9, b - 3.4, rush); put('DT1', L + 0.9, b - 1.2, rush); put('DT2', L + 0.9, b + 1.2, rush); put('DE2', L + 0.9, b + 3.4, rush);
    put('LB1', L + 1.1, b - 5.6, rush); put('LB2', L + 1.1, b + 5.6, rush); put('LB3', L + 5, b, zone(5, 0));
    const X = S_get(S, 'X', 'O'), Z = S_get(S, 'Z', 'O');
    put('CB1', L + 1.2, X ? X.y + 0.6 : b - 22, man('X')); put('CB2', L + 1.2, Z ? Z.y - 0.6 : b + 22, man('Z'));
    put('S1', L + 9, b, zone(9, 0)); put('S2', Math.min(L + 40, 104), b, zone(40, 0, true));
  } else {   // field-goal block: nine-man rush, two contain men on the wings
    const ys = [-4.6, -3.4, -2.2, -1, 0.2, 1.4, 2.6, 3.8, 5];
    ['DE1', 'DT1', 'DT2', 'DE2', 'LB1', 'LB2', 'LB3', 'S1', 'CB1'].forEach((s, i) => put(s, L + 0.9, b + ys[i], rush));
    put('CB2', L + 1.5, b + 7.5, man('X')); put('S2', L + 8, b - 7.5, man('Z'));
  }
  S.defPers = st === 'punt' ? 'Punt Return' : 'Field Goal Block';
}
function assignDefense(S, call) {
  const L = S.los, b = S.by * 0.4;
  const Z = (dx, dy, deep) => ({ type: 'zone', x: L + dx, y: U.clamp(b + dy, -24, 24), deep: !!deep });
  const M = (slot) => ({ type: 'man', tgt: slot });
  const R = { type: 'rush' };
  const RD = (d) => ({ type: 'rush', delay: d });   // delayed rush: read, then go
  const ZM = (dx, dy, deep) => Object.assign(Z(dx, dy, deep), { match: true });   // pattern-match zone: carry a vertical through the zone
  const A = {
    // ---- man
    C0: { CB1: M('X'), CB2: M('Z'), S1: M('TE'), S2: M('SL'), LB3: M('RB'), LB1: R, LB2: R },
    C1: { CB1: M('X'), CB2: M('Z'), LB3: M('SL'), S1: M('TE'), LB1: M('RB'), LB2: Z(8, 0), S2: Z(18, 0, true) },
    C2M: { CB1: M('X'), CB2: M('Z'), LB3: M('SL'), LB1: M('TE'), LB2: M('RB'), S1: Z(16, -11, true), S2: Z(16, 11, true) },
    SPY: { CB1: M('X'), CB2: M('Z'), LB3: M('SL'), S1: M('TE'), LB1: M('RB'), LB2: { type: 'spy' }, S2: Z(18, 0, true) },
    // ---- zone
    C2: { CB1: Z(5, -19), CB2: Z(5, 19), S1: Z(16, -11, true), S2: Z(16, 11, true), LB1: Z(8, -9), LB2: Z(9, 0), LB3: Z(8, 9) },
    C3: { CB1: Z(16, -17, true), CB2: Z(16, 17, true), S2: Z(20, 0, true), S1: Z(6, -15), LB1: Z(8, -6), LB3: Z(8, 6), LB2: Z(7, 15) },
    C4: { CB1: Z(14, -18, true), CB2: Z(14, 18, true), S1: Z(13, -7, true), S2: Z(13, 7, true), LB1: Z(6, -12), LB2: Z(8, 0), LB3: Z(6, 12) },
    C6: { CB1: Z(14, -18, true), S1: Z(13, -7, true), CB2: Z(5, 19), S2: Z(16, 11, true), LB1: Z(6, -12), LB2: Z(8, -1), LB3: Z(7, 9) },   // quarters to the field-left, cover 2 to the right
    PREV: { DE2: Z(10, 12), CB1: Z(18, -16, true), CB2: Z(18, 16, true), S1: Z(24, -8, true), S2: Z(24, 8, true), LB1: Z(10, -8), LB2: Z(12, 0), LB3: Z(10, 8) },
    // ---- match
    C3M: { CB1: ZM(16, -17, true), CB2: ZM(16, 17, true), S2: Z(20, 0, true), S1: ZM(6, -14), LB1: ZM(8, -6), LB3: ZM(8, 6), LB2: ZM(6, 14) },
    C4M: { CB1: ZM(14, -18, true), CB2: ZM(14, 18, true), S1: ZM(13, -7, true), S2: ZM(13, 7, true), LB1: Z(6, -12), LB2: Z(8, 0), LB3: Z(6, 12) },
    PALM: { CB1: Z(8, -17), CB2: Z(8, 17), S1: ZM(13, -10, true), S2: ZM(13, 10, true), LB1: Z(7, -8), LB2: Z(8, 0), LB3: Z(7, 8) },   // 2-read: corner sits on the out, safety caps #1
    // ---- pressure
    FZ: { DE2: Z(5, 13), CB1: Z(16, -17, true), CB2: Z(16, 17, true), S2: Z(20, 0, true), S1: Z(6, -12), LB2: Z(8, 0), LB1: R, LB3: R },
    MIKE: { CB1: M('X'), CB2: M('Z'), LB3: M('SL'), S1: M('TE'), LB1: M('RB'), LB2: R, S2: Z(18, 0, true) },                        // inside LB through the A gap, cover 1
    DBLA: { CB1: M('X'), CB2: M('Z'), LB3: M('SL'), S1: M('TE'), S2: M('RB'), LB1: R, LB2: R },                                     // both inside backers in the A gaps, cover 0
    OLB: { CB1: Z(16, -17, true), CB2: Z(16, 17, true), S2: Z(20, 0, true), S1: Z(6, -14), LB2: Z(8, -2), LB3: Z(7, 12), LB1: R },  // outside backer off the edge, cover 3
    CBB: { CB1: R, S1: M('X'), CB2: M('Z'), LB3: M('SL'), LB1: M('TE'), LB2: M('RB'), S2: Z(18, 0, true) },                       // boundary corner blitz, safety rotates down
    SB: { S1: R, CB1: M('X'), CB2: M('Z'), LB3: M('SL'), LB1: M('TE'), LB2: M('RB'), S2: Z(18, 0, true) },                         // safety blitz, cover 1
    EDGE: { LB1: R, LB3: R, CB1: M('X'), CB2: M('Z'), S1: M('SL'), LB2: M('TE'), S2: Z(18, 0, true) },                              // both edges + four down
    DELAY: { CB1: M('X'), CB2: M('Z'), LB3: M('SL'), S1: M('TE'), LB1: M('RB'), LB2: RD(0.9), S2: Z(18, 0, true) },                // mike reads, then comes late
  }[call] || {};
  for (const p of S.P) if (p.team === 'D') {
    p.assign = A[p.slot] || (['CB', 'S'].includes(p.role) ? Z(15, (p.y - b) * 0.5, true) : R);   // a sub-package DB without a listed job plays deep middle help
    if (['DL', 'DE'].includes(p.role) && !['DE1', 'DT1', 'DT2', 'DE2'].includes(p.slot)) p.assign = R;   // an extra lineman (goal line) rushes
  }
  const sd = S.setup.adj && S.setup.adj.safety; if (sd && sd !== 'normal') for (const p of S.P) if (p.team === 'D' && p.role === 'S' && p.assign.type === 'zone' && p.assign.deep) p.assign.x += sd === 'deep' ? 3 : -4;
  // v34 tendency adjustments (CPUAI): shade the box toward the side the offence keeps running, and roll the nearest deep
  // safety toward the receiver it keeps targeting. Alignment only — the players still have to make the play.
  const sl = S.setup.adj && S.setup.adj.slide; if (sl) for (const p of S.P) if (p.team === 'D' && (p.role === 'LB' || (p.role === 'S' && !(p.assign && p.assign.deep)))) { p.y = U.clamp(p.y + sl * 1.3, -PHY.HALFW + 1.2, PHY.HALFW - 1.2); if (p.assign && p.assign.type === 'zone') p.assign.y = U.clamp(p.assign.y + sl * 1.3, -24, 24); }
  const bk = S.setup.bracket && S_get(S, S.setup.bracket, 'O');
  if (bk) { const sf = S.P.filter((p) => p.team === 'D' && p.role === 'S' && p.assign && p.assign.type === 'zone' && p.assign.deep).sort((a, c) => Math.abs(a.y - bk.y) - Math.abs(c.y - bk.y))[0]; if (sf) sf.assign.y = U.clamp(U.lerp(sf.assign.y, bk.y, 0.4), -24, 24); }
}

function buildFG(S) {
  if (!S.setup.practice && !S.setup.noPen && typeof PEN !== 'undefined') { const f = maybeFlag(S, 'kdog', null, 1, { by: 'O' }) || maybeFlag(S, 'kform', null, 1, { by: 'O' }); if (f) { f.enforced = true; S.los -= 5; S.kickPre = f; S.msgs.push('🚩 ' + PEN.name(f.id, S.setup.level) + ' · KICK MOVES BACK 5 YARDS'); } }
  const L = S.los, by = 0, oR = S.setup.offR, dR = S.setup.defR;
  S.by = 0;
  for (let i = -4; i <= 4; i++) addP(S, 'OL' + i, i === 0 ? 'OL' : (Math.abs(i) > 3 ? 'TE' : 'OL'), 'O', L - 0.7, by + i * 1.25, oR, { num: 50 + i + 4 });
  addP(S, 'H', 'QB', 'O', L - 7, by + 0.4, oR, { num: 14 });
  addP(S, 'K', 'K', 'O', L - 9.6, by - 1.6, oR, { num: S.setup.user.num });
  for (let i = -5; i <= 4; i++) addP(S, 'R' + i, 'DL', 'D', L + 0.9, by + i * 1.2 + 0.6, dR, { num: 90 + i + 5 });
  for (const p of S.P) if (p.team === 'D') p.assign = { type: 'rush' };
  S.ball.holder = S_get(S, 'OL0', 'O'); S.ball.x = L; S.ball.y = 0; S.ball.z = 0.3;
  S.kick = { stage: 0, aim: 0, power: 0, acc: 0, t: 0, angle: 37 * Math.PI / 180, fg: true };
}

function buildKickoff(S) {
  const L = S.los, oR = S.setup.offR, dR = S.setup.defR; S.by = 0;
  addP(S, 'K', 'K', 'O', L - 7, 0, oR, { num: S.setup.user.num });
  const lanes = [-22, -17, -12, -7, -3, 3, 7, 12, 17, 22];
  lanes.forEach((y, i) => addP(S, 'KC' + i, 'LB', 'O', L - 1, y, oR, { num: 20 + i * 3 }));
  addP(S, 'KR', 'RB', 'D', 92, 0, dR, { num: 2 });
  addP(S, 'KR2', 'WR', 'D', 85, 8, dR, { num: 4 });
  [-15, -6, 6, 15].forEach((y, i) => addP(S, 'FL' + i, 'LB', 'D', L + 13, y, dR, { num: 40 + i }));
  [-18, -9, 0, 9, 18].forEach((y, i) => addP(S, 'BL' + i, 'OL', 'D', L + 22, y, dR, { num: 60 + i }));
  S.ball.holder = null; S.ball.st = 'tee'; S.ball.x = L; S.ball.y = 0; S.ball.z = 0.25;
  S.kick = { stage: 0, aim: 0, power: 0, acc: 0, t: 0, angle: 44 * Math.PI / 180, ko: true };
  if (S.setup.onside) onsideAlign(S);
}

// --------------------------------------------------------------------
//  Movement physics
// --------------------------------------------------------------------
function steer(p, dx, dy, sprint, dt) {
  if (p.down) { p.vx *= 0.85; p.vy *= 0.85; return; }
  if (p.inAir) return;
  if (p.fooled > 0) { p.vx *= 0.995; p.vy *= 0.995; return; }
  const mag = Math.min(1, Math.hypot(dx, dy));
  let cap = p.maxSpd * (sprint ? 1 : 0.72) * (0.8 + 0.2 * p.stamina) * mag;
  if (hasAb(p, 'burst') && sprint) cap *= 1.03;
  if (p.turbo && sprint && !steer.ret) cap *= 1.07; // turbo burst (costs extra stamina); on kick/punt returns speed is the ratings alone
  if (p.stun > 0) cap *= 0.2;
  const W = steer.W; if (W) cap *= W.spd;
  const Y = steer.Y; // after a catch: pursuit closes fast unless the catcher has built up a long sprint
  if (Y) { if (p === Y.car) cap *= Y.gather; else if (p.team !== Y.car.team) cap *= 1 + Y.boost; }
  const [ux, uy] = U.unit(dx, dy);
  const tvx = ux * cap, tvy = uy * cap;
  let ax = tvx - p.vx, ay = tvy - p.vy;
  const sp = Math.hypot(p.vx, p.vy);
  const dot = sp > 0.3 && mag > 0 ? (p.vx * ux + p.vy * uy) / sp : 1;
  let a = p.acc * (0.75 + 0.45 * p.agi);
  // v33: sprint acceleration falls off as a man nears top speed (quick first steps, a gentler top end) instead of one
  // flat rate; same average, so ratings keep their meaning. (A heavier-men-turn-slower term was tried and dropped: it
  // weakened run blocking, -18% yards per carry in the seeded A/B.)
  if (dot >= 0.8 && mag > 0) a *= 1.22 - 0.5 * U.clamp(sp / p.maxSpd, 0, 1);
  if (dot < 0.2) a *= 1.2; // planting foot / braking is stronger than accelerating
  if (dot < 0.8) a *= 1 - 0.38 * (sp / p.maxSpd) * (1 - p.agi); // hard to cut at top speed
  if (p.burst > 0) a *= 1.45;
  if (p.turbo && sprint) a *= 1.15;
  if (W) a *= W.grip; // wet / snowy footing
  if (p.cutBoost) a *= 1 + p.cutBoost;
  const m = Math.hypot(ax, ay), lim = a * dt;
  if (m > lim) { ax *= lim / m; ay *= lim / m; }
  p.vx += ax; p.vy += ay;
  if (sprint && sp > p.maxSpd * 0.75) p.stamina = Math.max(0, p.stamina - dt * 0.045 * (1.35 - nr(p.R.STA)) * (p.turbo ? 2.6 : 1));
  else if (p.isUser) { if (sp > p.maxSpd * 0.6) p.stamina = Math.max(0, p.stamina - dt * 0.004); } // your gas tank only refills on the sideline
  else p.stamina = Math.min(1, p.stamina + dt * 0.05);
}
// ---- field boundaries (v32) ---------------------------------------------------------------------------------------
// The field of play is |y| <= HALFW (sidelines) and -10 <= x <= 110 (end lines); the lines themselves are out of bounds.
// footOut: a man's feet are on or beyond a boundary line (feet sit within ~0.12 yd of the body centre).
const FOOT = 0.12;
// signed distance of a man's feet inside the nearest boundary (sideline / end lines); <= 0 means out (replay evidence)
function bmargin(p) { return Math.min(PHY.HALFW - (Math.abs(p.y) + FOOT), 110 - (p.x + FOOT), (p.x - FOOT) + 10); }
function footOut(p) { return Math.abs(p.y) + FOOT >= PHY.HALFW || p.x + FOOT >= 110 || p.x - FOOT <= -10; }
// AI boundary awareness: anticipates the sideline / end line from position, velocity and braking ability and bends the
// desired heading parallel to the line before the man gets there (speed is kept, only the outward share is removed, so a
// route still breaks toward the sideline and then runs along it). Contact can still push anyone out (collide() is
// untouched) and user-controlled men are never steered. A ball carrier goes out on purpose when the clock calls for it,
// or to avoid a hit he can't escape when he's already on the boundary.
function boundAware(S, p, mx, my, sprint) {
  const car = S.carrier === p, H = PHY.HALFW, mg = 0.8;   // margin: centre of mass stays ~0.8 yd inside the line
  let mag = Math.min(1, Math.hypot(mx, my));
  if (mag < 0.01) {   // standing still: a man left outside the field (shoved out, overran it) walks back in
    if (car || (Math.abs(p.y) < H && p.x < 110 && p.x > -10)) return [mx, my];
    mx = Math.abs(p.y) >= H ? 0 : p.x >= 110 ? -1 : 1; my = Math.abs(p.y) >= H ? -Math.sign(p.y) : 0; mag = 0.5; mx *= 0.5; my *= 0.5;
  }
  if (car) {
    if (S.setup.clockOut && p.team === 'O' && !S.intBy && Math.abs(p.y) > PHY.HALFW - 10 && p.x < 100) {   // late and needing time: get to the sideline and stop the clock
      const s = Math.sign(p.y), nx = mx, ny = my + s * 0.8 * mag, n = Math.hypot(nx, ny) || 1; return [nx / n * mag, ny / n * mag];
    }
    if (Math.abs(p.y) > H - 2.6) {   // pinned on the boundary with a tackler arriving from inside: some backs step out, some lower the shoulder
      const dir = p.team === 'O' ? 1 : -1;
      const near = S.P.some((o) => o.team !== p.team && !o.down && !o.eng && Math.hypot(o.x - p.x, o.y - p.y) < 2.6 && Math.abs(o.y) < Math.abs(p.y) + 0.5 && (o.x - p.x) * dir > -1.2);
      if (near) {
        if (p.stepOut == null) p.stepOut = U.chance(p.slot === 'QB' ? 0.8 : 0.45 + 0.25 * (1 - nr(p.R.BTK != null ? p.R.BTK : p.R.STR)));   // decided once per run
        if (p.stepOut) { const s = Math.sign(p.y), ny = my + s * 0.9 * mag, n = Math.hypot(mx, ny) || 1; return [mx / n * mag, ny / n * mag]; }
        return [mx, my];
      }
    }
  }
  const spd = p.maxSpd * (sprint ? 1 : 0.72) * mag, brake = Math.max(2.5, p.acc * (0.75 + 0.45 * (p.agi || 0.5)) * 0.4);   // the lateral decel steer() actually delivers at speed (cuts are weaker at top speed)
  let ux = mx / mag, uy = my / mag, tvx = ux * spd, tvy = uy * spd;
  const lim = (dist) => Math.sqrt(2 * brake * Math.max(0, dist));   // the fastest outward speed he can still stop from in time
  let hit = false;
  for (const s of [1, -1]) {   // sidelines
    const D = H - mg - s * p.y, vo = s * p.vy, L = lim(D - Math.max(vo, 0) * 0.25);   // momentum look-ahead
    if (vo > L + 0.3 && D < 6) { tvy = -s * Math.min(spd, (vo - L) * 2.5); hit = true; continue; }   // drifting out on momentum: plant and pull back
    if (s * tvy <= 0) continue;
    if (s * tvy > L) { tvy = D < 0 ? -s * Math.min(2, -D * 3) : s * L; hit = true; }   // inside the margin already: ease back in
  }
  if (!car || p.team === 'D') for (const s of [1, -1]) {   // end lines (a ball carrier on offense scores at the goal line long before)
    const line = s > 0 ? 110 : -10, D = s * (line - p.x) - mg, vo = s * p.vx, L = lim(D - Math.max(vo, 0) * 0.25);
    if (vo > L + 0.3 && D < 6) { tvx = -s * Math.min(spd, (vo - L) * 2.5); hit = true; continue; }
    if (s * tvx <= 0) continue;
    if (s * tvx > L) { tvx = D < 0 ? -s * Math.min(2, -D * 3) : s * L; hit = true; }
  }
  if (!hit) return [mx, my];
  // a man angling along the boundary (streak, fade, wheel, pursuit) keeps his speed: what came off the outward component goes
  // along the line. A man heading straight at it (a flat, an out) has reached the end of that path: he settles at the
  // boundary instead of being turned into an upfield sprint his route never called for.
  const rest = spd * spd - tvx * tvx - tvy * tvy, along = Math.min(Math.abs(ux), Math.abs(uy)) / Math.max(Math.abs(ux), Math.abs(uy), 1e-6);
  if (rest > 0 && (along > 0.35 || car)) {
    if (Math.abs(uy) > Math.abs(ux) && Math.abs(tvy) < Math.abs(uy * spd) - 1e-6) { const sx = Math.sign(ux) || Math.sign(p.vx) || (p.team === 'O' ? 1 : -1); tvx = sx * Math.sqrt(tvx * tvx + rest); }
    else if (Math.abs(tvx) < Math.abs(ux * spd) - 1e-6) { const sy = Math.sign(uy) || Math.sign(p.vy) || -Math.sign(p.y) || 1; tvy = sy * Math.sqrt(tvy * tvy + rest); }
  }
  const n = Math.hypot(tvx, tvy) || 1; return [tvx / n * mag, tvy / n * mag];
}
function toward(p, tx, ty, slow = 1.2) {
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d < 0.08) return [0, 0];
  const k = Math.min(1, d / slow);
  return [dx / d * k, dy / d * k];
}

// --------------------------------------------------------------------
//  Main step
// --------------------------------------------------------------------
// which keyboard drives this player: host/local = 'A', the online opponent = 'B'
function inpFor(S, p) { return p && p.ctl === 'B' && S.inp2 ? S.inp2 : S._inp; }
// 1v1: whoever ends up with the ball is controlled by the player on that side of the ball
function mpHandoff(S) {
  const c = S.carrier; if (!c || c.isUser) return;
  const old = c.team === 'O' ? (S.user && S.user.team === 'O' ? S.user : S.P.find((p) => p.isUser && p.team === 'O')) : (S.user2 || S.P.find((p) => p.isUser && p.team === 'D'));
  if (!old) return;
  old.isUser = false; c.isUser = true; c.ctl = old.ctl; c.camDir = old.camDir;
  if (old === S.user) S.user = c; else if (old === S.user2) S.user2 = c;
  // the other controller jumps to whoever on his side can make the tackle
  const chaser = c.team === 'D' ? S.user : S.user2;
  // a DB in coverage keeps his man on a trick pass / play action (Tab switches if he wants the ball carrier)
  const dbHold = chaser && (chaser.role === 'CB' || chaser.role === 'S') && S.play && (S.play.type === 'pass' || S.play.seq) && c.team === 'O' && !S.thrown && !S.caught;
  if (chaser && chaser.team !== c.team && !dbHold) {
    let best = null, bd = 1e9; for (const q of S.P) if (q.team === chaser.team && !q.down && !q.eng) { const d = U.dist(q, c); if (d < bd) { bd = d; best = q; } }
    if (best && best !== chaser) { chaser.isUser = false; best.isUser = true; best.ctl = chaser.ctl; best.camDir = chaser.camDir; if (chaser === S.user) S.user = best; else S.user2 = best; }
  }
}
// 50/50 balls: as the throw arrives, the receiver's controller times ↓ on a shrinking ring. Wide open = no meter, easy catch.
function catchMeter(S) {
  const P = S.pass; if (!S.thrown || !P || P.away || S.ball.st !== 'air' || S.cm) return;
  const tArr = P.t0 + P.T; if (tArr - S.t > 0.8) return;
  // v46: in career mode a QB only throws it — the catch (and its 50/50 meter) belongs to the receiver
  const tg = P.target, owner = tg && tg.isUser ? tg : !S.setup.career && P.thrower && P.thrower.isUser && P.thrower.team === (tg && tg.team) ? P.thrower : null;
  if (!tg) return;
  let cd = 99; for (const o of S.P) if (o.team !== tg.team && !o.down) cd = Math.min(cd, Math.hypot(o.x - P.land.x, o.y - P.land.y));
  S.cm = { owner, tg, tArr, t0: S.t, open: cd > 2.6, cd, q: null };
}
function switchDefender(S, p) {
  const b = S.ball, tgt = S.carrier || (S.pass && S.pass.land) || b; let best = null, bd = 1e9;
  for (const q of S.P) if (q.team === 'D' && q !== p && !q.down && !q.eng) { const d = Math.hypot(q.x - tgt.x, q.y - tgt.y); if (d < bd) { bd = d; best = q; } }
  if (!best) return;
  p.isUser = false; best.isUser = true; best.ctl = p.ctl; best.camDir = p.camDir; S.user2 = best; S.msgs.push('SWITCH');
}
// v38: the play the human is controlling right now (touch controls read it to show the buttons that fit the moment)
const LIVE = { S: null, at: 0 };
function stepPlay(S, dt, inp) {
  // v47b: a throw charge dies with the chance to throw (strip-sack, fumble, scramble past the line, whistle) — the meter and the cocked arm never hang around
  if (S.qbCharge && (S.phase !== 'live' || S.thrown || !S.qbCharge.by || S.ball.holder !== S.qbCharge.by || S.qbCharge.by.down || S.qbCharge.by.x >= S.los + 0.2)) S.qbCharge = null;
  if (typeof IN !== 'undefined' && inp === IN) { LIVE.S = S; LIVE.at = Date.now(); }
  S.t += dt; S._inp = inp; steer.W = S.setup.weather || null; steer.ret = S.kind === 'kickoff' || S.kind === 'punt';
  steer.Y = null;
  if (S.yac && S.carrier === S.caught && S.carrier) {
    const Yc = S.yac, car = S.carrier, since = S.t - Yc.t, sp = Math.hypot(car.vx, car.vy);
    // only a sustained full-speed run (≈2s+) earns separation; a sprint right off the catch doesn't
    if (sp > car.maxSpd * 0.86 && car.stamina > 0.1) Yc.run += dt; else Yc.run = Math.max(0, Yc.run - dt * 2.5);
    const earned = U.clamp((Yc.run - 1.8) / 2.4, 0, 1) * 0.8, gain = car.x - Yc.x;
    const base = 0.27 * (S.diff.pd || 1) + (gain > 12 ? 0.06 : 0);
    steer.Y = { car, gather: since < 0.6 ? 0.72 : 1, boost: since < 0.25 ? 0 : base * (1 - earned) };
  }
  if (S.phase === 'pre') { preSnap(S, dt, inp); return; }
  if (S.phase === 'dead') {
    S.deadT += dt;
    // v48: the whistle stops the play, not the bodies. Anyone in the air keeps flying (gravity, momentum) and lands before
    // he goes down; a runner coasts to a stop instead of freezing; a slide finishes its slide. The result is already
    // decided — this only lets the motion complete, and the presentation (banner, ref signal, next play) waits for it.
    let busy = false;
    for (const p of S.P) {
      if (p.inAir || p.z > 0) {
        p.vz -= PHY.G * dt; p.z += p.vz * dt; busy = true;
        if (p.z <= 0) { p.z = 0; p.vz = 0; p.inAir = false; if (p.landFall) { fall(p, p.landFall, 9, 'fall'); p.landFall = null; p.vx *= 0.55; p.vy *= 0.55; p.skid = 1; } }
      } else if (p.slideA && S.t - p.slideT < 1.2) {   // v46: a feet-first slide carries on along the turf and scrubs off its speed (2-3 yd)
        const sp = Math.hypot(p.vx, p.vy), ns = Math.max(0, sp - p.slideA * dt); if (sp > 0) { p.vx *= ns / sp; p.vy *= ns / sp; } if (ns <= 0) p.slideA = 0; else busy = true;
      } else {
        const sp = Math.hypot(p.vx, p.vy), dec = p.skid ? 11 : p.down ? 30 : 7.5, ns = Math.max(0, sp - dec * dt);   // skid on the belly after a dive, pile-ups stop, runners coast
        if (sp > 0) { p.vx *= ns / sp; p.vy *= ns / sp; } if (ns <= 0.05) p.skid = 0; else if (p.skid) busy = true;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    S.animBusy = busy; if (!busy && S.settledT == null) S.settledT = S.deadT;
    if (S.ball.st === 'air' || S.ball.st === 'loose' || S.ball.st === 'kick' || S.ball.st === 'lat') ballPhysics(S, dt, true);
    let hold = 1.7; if (S.flagObjs && S.flagObjs.length) { const last = Math.max(...S.flagObjs.map((f) => f.t0 + f.T)); hold = Math.max(hold, Math.min(3, last - (S.t - S.deadT) + 0.8)); }
    const settled = S.settledT != null || S.deadT > ANIM_CAP;   // never stuck: a motion that won't finish is cut at the cap
    S.settled = settled;
    if (S.deadT > hold && settled) S.over = true;
    return;
  }
  for (const p of S.P) {
    p.stun = Math.max(0, p.stun - dt); p.fooled = Math.max(0, p.fooled - dt); p.shedCD -= dt; p.tackleCD -= dt; p.moveCD -= dt;
    p.burst = Math.max(0, p.burst - dt); p.moveT -= dt; if (p.moveT <= 0 && p.move) endMove(S, p);
    if (p === S.carrier && !p.isUser) aiDive(S, p);
    if (p.down) { p.downT -= dt; if (p.downT <= 0 && p !== S.carrier) { p.down = false; p.ast = 'stand'; } else if (p !== S.carrier && typeof ANIM !== 'undefined' && p.downT < ANIM.recT(p) && p.ast !== 'getup') p.ast = 'getup'; }
    p.hist.push(p.vx, p.vy); if (p.hist.length > 80) p.hist.splice(0, 2);
    if (S.kind === 'scrimmage' && p.team === 'O' && !S.thrown && p.role !== 'OL' && Math.abs(p.y) > PHY.HALFW + 0.25) p.wentOOB = true;
  }
  // snap animation
  if (S.ball.st === 'snap') snapBall(S, dt);
  // decide controls
  for (const p of S.P) {
    let c; p.turbo = false;
    // 1v1 returner: AI fields the kick, you take over once it's in your hands
    if (p.isUser && !((S.kind === 'kickoff' || S.kind === 'punt') && p.team === 'D' && !S.carrier && ['KR', 'PR'].includes(p.slot) && !ST.userField(S, p, inpFor(S, p)))) c = userControl(S, p, dt, inpFor(S, p));
    else c = S.kind === 'scrimmage' ? aiScrimmage(S, p, dt) : aiSpecial(S, p, dt);
    if (p.eng) continue; // engaged players move through block physics
    p.cutBoost = c[3] || 0;
    if (!p.isUser && S.kind === 'scrimmage') { const w = boundAware(S, p, c[0], c[1], c[2]); c[0] = w[0]; c[1] = w[1]; }
    steer(p, c[0], c[1], c[2], dt);
  }
  if (S.kind !== 'scrimmage') kickStep(S, dt, inpFor(S, S.user || S.P.find((p) => p.team === 'O' && (p.slot === 'K' || p.slot === 'P'))));
  updateBlocks(S, dt);
  // integrate
  for (const p of S.P) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.inAir || p.z > 0) { p.vz -= PHY.G * dt; p.z += p.vz * dt; if (p.z <= 0) { p.z = 0; p.vz = 0; p.inAir = false; } }
    const sp = Math.hypot(p.vx, p.vy); p.anim += sp * dt * 2.3;
    if (sp > 0.4) p.face = [p.vx / sp, p.vy / sp];
  }
  collide(S);
  if (S.kind === 'scrimmage' && S.phase === 'live' && S.play) { if (S.play.tush) tushStep(S, dt); if (S.play.seq) trickStep(S); if (S.play.kneel) kneelStep(S); }
  if (S.onside) onsideTrack(S);
  const qc = S.carrier;
  if (S.kind === 'scrimmage' && qc && qc.slot === 'QB' && !S.thrown && S.play.type === 'pass' && S.scrambleT == null && S.snapT != null && S.t - S.snapT > 0.45 && (Math.abs(qc.y - S.by) > 4.8 || qc.x > S.los - 0.8)) { S.scrambleT = S.t; S.msgs.push('QB SCRAMBLE'); if (qc.isUser) S.ev.scramble = true; }
  if (S.ball.st === 'held' && S.ball.holder) { const h = S.ball.holder; S.ball.x = h.x + h.face[0] * 0.25; S.ball.y = h.y + h.face[1] * 0.25; S.ball.z = h.z + (h.down ? 0.25 : 1.05); }
  else if (S.ball.st !== 'snap' && S.ball.st !== 'tee' && S.ball.st !== 'dead') ballPhysics(S, dt, false);
  if (S.setup.mp && S.carrier && !S.carrier.isUser && S.ball.st === 'held') mpHandoff(S);
  catchMeter(S);
  if (S.carrier && S.phase === 'live') tackles(S, dt);
  if (S.phase === 'live') checkEnd(S);
  // v34: high-school tries and overtime: the ball is dead the moment the defence has it (no return); an interception waits for its in-bounds check
  if (S.phase === 'live' && S.setup.deadOnChange && S.carrier && S.carrier.team === 'D' && !(S.secure && S.t - S.secure.t <= 0.18) && S.kind === 'scrimmage') endPlay(S, 'tackle', S.carrier.x);
  if (S.phase === 'live' && S.proc && !S.proc.done) procStep(S);   // v34 catch process (control through contact / the ground)
  if (S.t > 30 && S.phase === 'live') endPlay(S, 'tackle', S.carrier ? S.carrier.x : S.los);
}

function preSnap(S, dt, inp0) {
  if (S.kind !== 'scrimmage') {
    // the kicking team runs its operation even when the human is the returner (or nobody is human: AI kicker swings on its own)
    const ku = S.P.find((p) => p.isUser && p.team === 'O' && (p.slot === 'K' || p.slot === 'P'));
    kickStep(S, dt, ku ? inpFor(S, ku) : (S.user ? inpFor(S, S.user) : { d: () => false, p: () => false, r: () => false }));
    return;
  }
  if (S.user2) preSnapUser(S, dt, S.user2, inpFor(S, S.user2));
  if (S.phase === 'pre') preSnapUser(S, dt, S.user, inpFor(S, S.user));
}
function preSnapUser(S, dt, u, inp) {
  if (u && u.team === 'D') {
    // pre-snap shading for defenders
    const lr = (inp.d('KeyD') ? 1 : 0) - (inp.d('KeyA') ? 1 : 0);
    const fb = (inp.d('KeyW') ? 1 : 0) - (inp.d('KeyS') ? 1 : 0);
    const cd = u.camDir || S.camDir; u.y += lr * cd * 2.5 * dt; u.x += fb * cd * 2.0 * dt;
    // render-only: the pre-snap shuffle drives the walk/shuffle animation (gameplay velocity at the snap is unchanged)
    u.preV = lr || fb ? [fb * cd * 2.0, lr * cd * 2.5] : null; if (u.preV) u.anim = (u.anim || 0) + Math.hypot(u.preV[0], u.preV[1]) * dt * 2.3;
    u.y = U.clamp(u.y, -PHY.HALFW + 1, PHY.HALFW - 1);
    if (u.x < S.los + 0.35) { S.ev.offside = true; S.preFoul = flag(S, 'nzi', u); S.phase = 'live'; endPlay(S, 'penalty', S.los); return; }
  }
  if (u !== S.user) return; // only the offense's controller owns the snap
  if (S.userSlot === 'QB' && u && u.team === 'O') {
    if (inp.d('KeyH')) for (let i = 0; i < 5; i++) if (inp.p('Digit' + (i + 1))) {
      const r = S_get(S, QB_KEYS[i], 'O'); if (!r) continue;
      const list = r.slot === 'RB' ? ['swing', 'flat', 'wheel', 'block'] : ['go', 'slant', 'out5', 'curl', 'in5', 'flat', 'stick', 'fade', 'post'];
      const cur = r.route ? r.route.name : 'block', nx = list[(list.indexOf(cur) + 1) % list.length];
      setRoute(S, r, nx); S.hot = (S.hot || 0) + 1; S.msgs.push('HOT ROUTE · #' + r.num + ' ' + nx.toUpperCase());
      if (S.play && S.play.read && !S.play.read.includes(r.slot) && nx !== 'block') S.play = Object.assign({}, S.play, { read: [...S.play.read, r.slot] });
    }
    // v48: SPACE (or the pad / touch SNAP, which send Space) calls the snap — the QB's cadence starts at once, the ball comes up ~0.5 s later.
    // One call per play: repeated presses don't re-schedule; the offense holds its pre-snap state until the ball moves.
    if (inp.p('Space') && S.snapCall == null) { S.snapCall = S.t; S.snapDue = S.t + SNAP_DELAY; S.msgs.push('SET… HUT!'); }
    if (S.snapCall != null && S.t >= S.snapDue) doSnap(S);
  } else if (S.t >= S.snapAt) doSnap(S);
}

const SNAP_DELAY = 0.5;
const ANIM_CAP = 2.2;   // v48: longest the presentation waits for a finishing motion   // v48: cadence → snap (input to ball moving)
function doSnap(S) {
  if (S.snapT != null || S.phase !== 'pre') return;   // never twice
  S.phase = 'live'; S.snapT = S.t; sfx(S, 'snap', {});
  const qb = S_get(S, 'QB', 'O');
  const play = S.play && S.play.id === S.setup.play.id ? S.play : S.setup.play;
  S.play = play;
  // direct snap (wildcat, fake punt / FG to the up back or kicker) or a long snap to a deep QB (punter / holder): flight time scales with depth
  const to = (play.direct && S_get(S, play.direct, 'O')) || qb, depth = Math.hypot(to.x - S.los, to.y - S.by);
  S.ball.st = 'snap'; S.ball.from = { x: S.los, y: S.by, z: 0.35 }; S.ball.to = to; S.ball.sT = 0; S.ball.snapDur = depth > 6 ? 0.32 + (depth - 5) * 0.045 : undefined;
  // play action / run setup
  if (play.type === 'run') {
    const rb = S_get(S, 'RB', 'O');
    const uc = S.form && S.form.uc;
    S.mesh = play.rbDraw ? { x: S.los - 6.2, y: S.by } : { x: S.los - (uc ? (play.quick ? 2.6 : 3.4) : 4.6), y: S.by + play.hole * 0.25 };
    S.hole = { x: S.los + 1, y: S.by + play.hole };
    if (play.carrier === 'RB' && !play.direct) rb.handoff = true;
    if (play.carrier === 'script') { S.mesh = { x: S.los - 3, y: S.by }; }
    if (play.option) { rb.paFake = true; rb.optionRB = true; }
  }
  if (play.pa) { const rb = S_get(S, 'RB', 'O'); rb.paFake = true; S.mesh = { x: S.los - (S.form && S.form.uc ? 3.6 : 4.6), y: S.by + 1 }; }
  if (play.pull) for (const s of play.pull) { const o = S_get(S, s, 'O'); if (o) o.pull = true; }
  if (play.seq) S.tr = { i: 0, t0: S.t, done: false, read: null };
  // reaction timers (play recognition)
  for (const p of S.P) {
    const prc = nr(p.R.PRC || p.R.AWR);
    p.reactAt = 0.25 + 0.55 * (1 - prc) + (hasAb(p, 'read') ? -0.15 : 0);
    // a fake: whoever doesn't sniff it out keeps playing the kick (rushing the punter / holder, running back to block) for a beat
    if (play.fake && p.team === 'D') { const alert = S.setup.fakeAlert != null ? S.setup.fakeAlert : 0.25; if (!U.chance(alert + 0.35 * prc)) { p.reactAt += U.rand(0.55, 1.05); p.fakeFooled = true; }
      // the ones who smell it: an edge rusher or a back-seven player peels off into the flat instead of rushing
      else if (p.assign && p.assign.type === 'rush' && ['LB', 'S', 'CB', 'DE'].includes(p.role) && Math.abs(p.y - S.by) > 2.5) p.assign = { type: 'zone', x: S.los + 4, y: U.clamp(S.by + Math.sign(p.y - S.by) * 8, -24, 24), deep: false }; }
    if (p.team === 'D' && p.assign && p.assign.type === 'man') p.manDelay = 0.26 - 0.18 * nr(p.R.MCV) - (hasAb(p, 'cover') ? 0.05 : 0);
  }
  // press jam
  const u = S.user;
  if (u && u.isUser && u.slot === 'DE1') u.snapWindow = 0.3 * (S.setup.pulse && S.setup.pulse.vsUser ? 1 - 0.5 * S.setup.pulse.v : 1);
  if (preSnapFouls(S)) return;
  for (const p of S.P) if (p.team === 'D' && p.role === 'CB' && Math.abs(p.x - S.los) < 2 && p.assign && p.assign.type === 'man') p.pressT = 0.9;
}

// fouls before / at the snap. Dead-ball fouls (false start, NZI, encroachment, delay) stop the play here;
// live-ball fouls at the snap (defensive offside, illegal formation/shift/motion, 12 men) are flagged and the play goes on.
function preSnapFouls(S) {
  if (S.kind !== 'scrimmage' || S.setup.practice || S.setup.noPen || typeof PEN === 'undefined') return false;
  const PU = S.setup.pulse, roadOff = PU && (PU.vsUser ? S.setup.userSide === 'O' : S.setup.userSide === 'D');
  const noise = roadOff ? 1 + Math.max(0, PU.v - 0.35) * 3.2 : 1; // a loud road crowd drowns the snap count
  const dead = (f) => { if (!f) return false; S.preFoul = f; S.phase = 'live'; endPlay(S, 'penalty', S.los); return true; };
  const off = S.P.filter((p) => p.team === 'O' && !p.isUser && p.slot !== 'QB'), qb = S_get(S, 'QB', 'O');
  for (const p of off) { const m = p.role === 'OL' ? 1 : p.role === 'TE' ? 0.67 : 0.15; if (dead(maybeFlag(S, 'fs', p, m * noise))) return true; }
  if (!(S.userSlot === 'QB' && S.user && S.user.team === 'O') && qb && dead(maybeFlag(S, 'dog', qb, 1))) return true;
  const front = S.P.filter((p) => p.team === 'D' && !p.isUser && (p.role === 'DE' || p.role === 'DL'));
  for (const p of front) { if (dead(maybeFlag(S, 'nzi', p, 1)) || dead(maybeFlag(S, 'enc', p, 1))) return true; }
  for (const p of S.P) if (p.team === 'D' && !p.isUser && (p.role === 'DE' || p.role === 'DL' || p.role === 'LB') && Math.abs(p.x - S.los) < 2.5) { const f = maybeFlag(S, 'doff', p, 1); if (f) { p.reactAt = Math.max(0, (p.reactAt || 0.3) - 0.25); break; } }
  maybeFlag(S, 'iform', U.pick(off.filter((p) => p.role === 'WR' || p.role === 'TE')) || off[0], 1);
  maybeFlag(S, 'ishift', U.pick(off) || null, S.play && S.play.motion ? 2 : 1);
  maybeFlag(S, 'imot', U.pick(off.filter((p) => p.role === 'WR' || p.role === 'RB')) || null, S.play && S.play.motion ? 2 : 0.5);
  maybeFlag(S, 'd12', null, 1, { by: 'D' });
  return false;
}
function snapBall(S, dt) {
  const b = S.ball, q = b.to; b.sT += dt;
  const T = b.snapDur || (S.kind === 'scrimmage' ? 0.32 : 0.45);
  const k = Math.min(1, b.sT / T);
  b.x = U.lerp(b.from.x, q.x, k); b.y = U.lerp(b.from.y, q.y, k); b.z = U.lerp(b.from.z, 1.2, k) + Math.sin(k * Math.PI) * 0.4;
  b.spin += dt * 20;
  if (k >= 1) {
    if (S.kind === 'scrimmage' && U.chance(0.004)) { // bad snap
      b.st = 'loose'; b.vx = -2; b.vy = U.rand(-2, 2); b.vz = 1; S.carrier = null; S.msgs.push('Bad snap!'); return;
    }
    b.st = 'held'; b.holder = q; S.carrier = S.kind === 'scrimmage' ? q : null; S.qbStart = { x: q.x, y: q.y };
    if (S.kind === 'scrimmage' && q.slot !== 'QB') { S.runPhase = S.play.type === 'run'; S.handT = S.t; S.directSnap = true; q.meshDone = true; }
    if (S.play && S.play.type === 'run' && S.play.carrier === 'QB') S.runPhase = false;
  }
}

// --------------------------------------------------------------------
//  User control
// --------------------------------------------------------------------
function inputDir(S, inp, p) {
  const cd = p && p.camDir ? p.camDir : S.camDir;
  const f = (inp.d('KeyW') ? 1 : 0) - (inp.d('KeyS') ? 1 : 0);
  const r = (inp.d('KeyD') ? 1 : 0) - (inp.d('KeyA') ? 1 : 0);
  const [x, y] = U.unit(f * cd, r * cd);
  return [x, y];
}
function userControl(S, p, dt, inp) {
  const [dx, dy] = inputDir(S, inp, p);
  const sprint = inp.d('ShiftLeft') || inp.d('ShiftRight');
  if (S.kind !== 'scrimmage' && p.slot === 'K') {
    if (S.kick && S.kick.stage < 4) return [0, 0, false];
    if (S.kind === 'kickoff' && S.carrier && S.carrier.team === 'D') return [dx, dy, sprint]; // kicker can chase returner
    return [dx, dy, sprint];
  }
  if (p.snapWindow > 0) { p.snapWindow -= dt; if (dx * (p.camDir || S.camDir) > 0.3 && !p.gotOff) { p.gotOff = true; p.burst = 0.6; S.msgs.push('GREAT GET-OFF'); } }
  if (S.kind === 'scrimmage' && S.play.seq && S.tr && !S.tr.done && p.slot === 'QB' && S.ball.st === 'snap') {   // trick play: the QB opens toward the first exchange while the snap is on its way
    const st = trCur(S), t = st && st.give && S_get(S, st.give, 'O'); return t ? [...toward(p, U.lerp(p.x, t.x, 0.35), U.lerp(p.y, t.y, 0.35), 0.4), false] : [0, 0, false]; }
  if (S.kind === 'scrimmage' && S.play.option && p.slot === 'RB' && !S.optionDone && S.carrier !== p) return aiOffense(S, p, dt);
  if (S.kind === 'scrimmage' && S.play.option && p.slot === 'QB' && S.carrier === p && !S.optionDone && S.snapT != null) {
    const rb = S_get(S, 'RB', 'O'), te = S.t - S.snapT;
    if (inp.p('Digit5') && U.dist(rb, p) < 2.2) { S.ball.holder = rb; S.carrier = rb; S.runPhase = true; S.handT = S.t; S.optionDone = true; S.msgs.push('GIVE'); return [0, 0, false]; }
    if (te > 1.0) { S.optionDone = true; S.msgs.push('QB KEEPS'); }
  }
  if (S.kind === 'scrimmage' && S.play.type === 'run' && S.play.carrier === 'RB' && !S.handT) {
    if (p.slot === 'QB' || (p.slot === 'RB' && p.handoff)) return aiOffense(S, p, dt); // auto mesh / handoff
  }
  if (p.role === 'OL' && p.team === 'O' && S.kind !== 'kickoff') return userLineman(S, p, dt, inp, dx, dy, sprint);
  if (S.carrier === p) return userCarrier(S, p, dx, dy, sprint, inp);
  // B: call for the ball (receivers before the throw) or signal you're the trailer for a lateral
  if (inp.p('KeyB') && p.team === 'O' && S.kind === 'scrimmage' && S.phase === 'live') {
    if (!S.thrown && S.play.type === 'pass' && !S.runPhase && ['X', 'Z', 'SL', 'RB', 'TE'].includes(p.slot) && S.callBall == null) { S.callBall = S.t; S.msgs.push('CALLING FOR THE BALL'); }
    else if (S.carrier && S.carrier.team === p.team && S.carrier !== p) { S.callLat = S.t; S.msgs.push('TRAILER! PITCH IT!'); }
  }
  // defensive buttons
  const onDef = S.carrier ? S.carrier.team !== p.team : p.team === 'D';
  if (onDef) {
    if (inp.p('Space') && p.moveCD <= 0 && !p.down) { p.move = 'dive'; p.moveT = 0.45; p.moveCD = 1.5; const [fx, fy] = dx || dy ? [dx, dy] : p.face; p.vx += fx * 3; p.vy += fy * 3; }
    // ↑ hit stick · ← → pass-rush moves when engaged (← finesse, → power) · R strip · Space dive
    if ((inp.p('ArrowUp') || inp.p('KeyF')) && p.moveCD <= 0) { p.move = 'hit'; p.moveT = 0.4; p.moveCD = 1.0; p.burst = 0.4; }
    if (inp.p('KeyR') && p.moveCD <= 0) { p.move = 'strip'; p.moveT = 0.5; p.moveCD = 1.0; }
    const fin = inp.p('ArrowLeft') || inp.p('KeyQ'), pow = inp.p('ArrowRight') || inp.p('KeyE');
    if (p.eng && (fin || pow)) passRushMove(S, p, fin ? 'finesse' : 'power', dx, dy);
    if (inp.p('Tab') && S.setup.mp && p.team === 'D' && p === S.user2) switchDefender(S, p);
  }
  p.turbo = sprint && p.stamina > 0.12 && !p.eng;   // the same sprint burst for every human-controlled player (chasers included)
  // ↓ = smart catch / play the ball: aggressive in traffic, run-after-catch when open, possession otherwise (J/K/L still work)
  if (inp.p('ArrowDown') && S.cm && S.cm.owner === p && S.cm.q == null && !S.cm.open) { const off = S.t - S.cm.tArr; S.cm.q = U.clamp(1 - Math.abs(off) / 0.28, 0, 1); S.cm.off = off; }
  if (inp.p('ArrowDown')) {
    let cd = 99; for (const o of S.P) if (o.team !== p.team && !o.down) cd = Math.min(cd, U.dist(o, p));
    p.uCatch = { type: p.team === 'O' ? (cd < 1.6 ? 'aggr' : cd > 3.5 ? 'rac' : 'poss') : (cd < 1.2 ? 'swat' : 'hawk'), t: S.t };
  }
  if (inp.p('KeyJ')) p.uCatch = { type: p.team === 'O' ? 'aggr' : 'hawk', t: S.t };
  if (inp.p('KeyK')) p.uCatch = { type: p.team === 'O' ? 'poss' : 'hawk', t: S.t };
  if (inp.p('KeyL')) p.uCatch = { type: p.team === 'O' ? 'rac' : 'swat', t: S.t };
  return [dx, dy, sprint, p.route ? 0.4 * nr(p.R.RTE) + (hasAb(p, 'cuts') ? 0.2 : 0) : 0];
}

// ---------------- user offensive lineman ----------------
// Move to your man and you lock on automatically. Hold toward him to anchor (pass pro) or drive him (run),
// Space = punch (a strong strike that buys time and can stun him). Your assignment has a red ring at the snap.
const OL_SLOTS = ['LT', 'LG', 'C', 'RG', 'RT'];
function olTarget(S, p) {
  const pass = S.play && S.play.type === 'pass'; let best = null, bd = 1e9;
  for (const d of S.P) {
    if (d.team !== 'D' || d.down) continue; const dx = d.x - p.x; if (dx < -1 || dx > (pass ? 6 : 9)) continue;
    if (d.eng && d.eng.b !== p) continue;
    const sc = Math.abs(d.y - p.y) * (pass ? 1.6 : 1.3) + Math.max(0, dx) * (pass ? 0.5 : 0.8) + (d.role === 'DL' ? 0 : pass ? 1.2 : 0.4);
    if (sc < bd) { bd = sc; best = d; }
  }
  return best;
}
function userLineman(S, p, dt, inp, dx, dy, sprint) {
  p.punch = Math.max(0, (p.punch || 0) - dt); p.punchCD = Math.max(0, (p.punchCD || 0) - dt);
  if (S.phase !== 'live') { S.olT = olTarget(S, p); return [0, 0, false]; }
  if (!S.olT || S.olT.down || (S.olT.eng && S.olT.eng.b !== p)) S.olT = olTarget(S, p);
  if (inp.p('Space') && p.punchCD <= 0) { p.punch = 0.4; p.punchCD = 1.1; S.msgs.push('PUNCH'); if (p.eng) { p.eng.r.stun = Math.max(p.eng.r.stun || 0, 0.25 + 0.2 * nr(p.R.STR)); p.eng.punches = (p.eng.punches || 0) + 1; } }
  if (!p.eng && p.stun <= 0) for (const d of S.P) if (d.team === 'D' && !d.down && d !== S.carrier && U.dist(d, p) < p.rad + d.rad + 0.4) { tryEngage(S, p, d); if (p.eng) { p.eng.x0 = d.x; break; } }
  if (p.eng) return [0, 0, false]; // the block itself moves you (see updateBlocks)
  if (!dx && !dy && S.olT) { const [tx, ty] = toward(p, S.olT.x - 0.5, S.olT.y, 0.6); return [tx * 0.35, ty * 0.35, false]; } // light assist so you square up
  return [dx, dy, sprint];
}
function userCarrier(S, p, dx, dy, sprint, inp) {
  if (S.kind === 'scrimmage' && S.play.kneel) return [0, 0, false];
  if (S.kind === 'scrimmage' && S.play.tush && S.tush && !S.tush.done) { S.tush.drive = dx * (p.camDir || 1) > 0.3 || (inp.d('KeyW') || inp.d('ArrowUp')); return [0, 0, false]; }   // hold forward: drive your legs in the pile
  if (S.kind === 'scrimmage' && S.play.seq && S.tr && !S.tr.done && !trUserTurn(S, p)) return aiTrick(S, p, PHY.DT) || [0, 0, false];   // the scripted exchanges run themselves
  // QB passing (before crossing LOS) — or the scripted passer of a trick play (halfback pass, Philly Special, reverse pass...)
  const trP = S.tr && S.tr.passer === p, keys = trP ? S.tr.read : QB_KEYS;
  const canThrow = (p.slot === 'QB' || trP) && !S.thrown && p.x < S.los + 0.2 && S.kind === 'scrimmage' && (S.play.type === 'pass' || trP);
  if (canThrow) {
    for (let i = 0; i < 5; i++) {
      const code = 'Digit' + (i + 1);
      // v47b: a key pressed before/through the snap counts once he has the ball (held = pressed when no charge is running)
      if (inp.p(code) || (!S.qbCharge && inp.d(code))) { const tgt = keys[i] && S_get(S, keys[i], 'O'); if (tgt && (tgt.route || trP)) S.qbCharge = { tgt, t: 0, by: p, z: meterZone(S) }; }
      if (S.qbCharge && inp.r(code) && S.qbCharge.tgt.slot === keys[i]) {
        // v51: the meter is ACCURACY, not height — release in the green zone and the ball goes where you aimed; early or
        // late sprays it (and sails it short / long). The flight is always a normal spiral, its arc set by the distance.
        const Z = S.qbCharge.z || meterZone(S), m = U.clamp(S.qbCharge.t / QB_METER.T, 0, 1), g = meterGrade(m, Z);
        const lead = [dx * 2.6, dy * 2.6];
        S.lastPower = m; S.lastMeter = m; S.lastGrade = g.k; S.lastLead = !!(dx || dy);
        if (g.k !== 'good') S.msgs.push(g.label);
        throwPass(S, p, S.qbCharge.tgt, null, lead, { meter: m, zone: Z }); S.qbCharge = null; if (trP) trNext(S); return [0, 0, false];
      }
    }
    if (S.qbCharge) S.qbCharge.t += PHY.DT;
    if (inp.p('KeyG')) { throwAway(S, p); return [0, 0, false]; }
  }
  if (p.slot === 'QB' && canThrow && !dx && !dy && S.snapT != null && !S.qbTookOver) {
    const te = S.t - S.snapT, play = S.play;
    if (te < (play.drop || 1.2) + 0.2) {
      let tx = S.los - (play.depth || 7), ty = S.by;
      if (play.pa && te < 0.65) { tx = S.los - 5.2; ty = S.by + 0.8; } else if (play.boot && te > 0.65) { tx = S.los - 6; ty = S.by + 8 * (play.flip ? -1 : 1); }
      [dx, dy] = toward(p, tx, ty, 0.4);
    }
  } else if (p.slot === 'QB' && (dx || dy)) S.qbTookOver = true;
  // V: give yourself up (context-sensitive: QB slide / returner end-zone knee / anyone else down at the spot) — carrier only
  if (inp.p('KeyV') && S.carrier === p && !p.down && !p.inAir) { ST.voluntaryDown(S, p); return [0, 0, false]; }
  // ball carrier moves (CFB-style)
  if (!p.down && !p.inAir && p.moveCD <= 0) {
    const sp = Math.hypot(p.vx, p.vy), [fx, fy] = sp > 0.5 ? [p.vx / sp, p.vy / sp] : p.face;
    // v46: E dives (anyone, QB included, for the extra yard), V slides / gives himself up; C still dives (legacy)
    const jL = inp.p('ArrowLeft') || inp.p('KeyQ'), jR = inp.p('ArrowRight');
    if (jL || jR) {
      const side = (jR ? 1 : -1) * (p.camDir || S.camDir); // screen right/left -> world
      const jk = nr(p.R.JKM) * (hasAb(p, 'juke') ? 1.25 : 1);
      const lat = 3.6 + 2.8 * jk * (0.6 + 0.4 * p.agi);
      // momentum transfer: keep part of forward speed, add lateral plant
      p.vx = p.vx * 0.55; p.vy = p.vy * 0.55; p.vy += side * lat * Math.sign(1);
      // lateral relative to world y (screen left/right)
      p.move = 'juke'; p.moveT = 0.35; p.moveCD = 0.7; S.msgs.push('JUKE');
      for (const d of S.P) if (d.team !== p.team && U.dist(d, p) < 3.4 && !d.eng) {
        const fool = 0.25 + 0.55 * jk - 0.35 * nr(d.R.PUR) - 0.15 * nr(d.R.AWR);
        if (U.chance(fool)) d.fooled = 0.35 + 0.25 * jk;
      }
    } else if (inp.p('KeyR')) { p.move = 'spin'; p.moveT = 0.55; p.moveCD = 0.9; p.vx *= 0.78; p.vy *= 0.78; p.spinUsed = false; S.msgs.push('SPIN'); }
    else if (inp.p('KeyF')) { p.move = 'stiff'; p.moveT = 0.75; p.moveCD = 0.9; S.msgs.push('STIFF ARM'); S.ev.stiffs = (S.ev.stiffs || 0) + 1; }
    else if (inp.p('ArrowUp') || inp.p('KeyT')) { p.move = 'truck'; p.moveT = 0.5; p.moveCD = 0.9; p.burst = 0.5; S.msgs.push('TRUCK'); }
    // v49b: no hurdle for a QB still in the pocket — a second SPACE after the (delayed) snap used to launch him in the air with the ball
    else if (inp.p('Space') && !(p.slot === 'QB' && S.kind === 'scrimmage' && !S.thrown && p.x < S.los + 0.5)) { p.move = 'hurdle'; p.moveT = 0.6; p.moveCD = 1.2; p.inAir = true; p.vz = 3.6; p.z = 0.01; S.msgs.push('HURDLE'); }
    else if (inp.p('KeyE') || inp.p('KeyC')) carrierDive(S, p, diveNeed(S, p, true));
  }
  markTrailers(S, p, p.team === 'O' ? 1 : -1);
  // Z: lateral / pitch backward to the nearest trailing teammate
  if (inp.p('KeyZ') && S.kind !== 'fg' && S.kind !== 'pat' && !p.down) {
    const tgt = trailerFor(S, p);
    if (tgt && !(p.slot === 'QB' && !S.thrown && S.play.type === 'pass' && p.x < S.los && tgt.slot !== 'RB')) { lateral(S, p, tgt); return [dx, dy, sprint]; }
    S.msgs.push('NO TRAILER');
  }
  p.protect = inp.d('KeyX');
  p.turbo = sprint && p.stamina > 0.12;
  // run assist: behind the line on a designed run, pressing "forward" follows the blocking toward the hole
  if (S.kind === 'scrimmage' && S.play.type === 'run' && S.hole && p.x < S.los + 0.8 && dx * 1 > 0.3) {
    let best = null, bs = -1e9;
    for (const gy of [S.hole.y, S.hole.y - 2.5, S.hole.y + 2.5, S.by + 5.5, S.by - 5.5]) { // pick the least crowded lane near the called hole
      let sc = -Math.abs(gy - S.hole.y) * 0.4;
      for (const o of S.P) if (o.team !== p.team && !o.down) { const d = Math.hypot(o.x - (S.los + 1), o.y - gy); if (!o.eng) sc -= 4 / (0.5 + d * d); }
      if (sc > bs) { bs = sc; best = gy; }
    }
    const [ax, ay] = U.unit(S.los + 1.5 - p.x, best - p.y);
    const [mx, my] = U.unit(dx * 0.35 + ax * 0.65, dy * 0.35 + ay * 0.65);
    return [mx, my, sprint];
  }
  return [dx, dy, sprint];
}

// v46: dives for every ball carrier, chosen by what the moment needs —
//  reach: near the sticks or the goal line, he leaves his feet and stretches the ball out with the ball arm (the ball, not
//         his body, sets the spot: ~0.7 yd past his pads; breaking the plane in the air scores)
//  oob:   by the sideline when the clock matters (or a human dives that way), he flies out of bounds to stop the clock
//  dive:  anything else — a forward dive for the last yard
function diveNeed(S, p, human) {
  const dir = p.team === 'O' ? 1 : -1, toGoal = dir > 0 ? 100 - p.x : p.x, mark = S.setup.firstDownX, toMark = p.team === 'O' && mark != null ? mark - p.x : 99;
  const edge = PHY.HALFW - Math.abs(p.y), out = Math.sign(p.y) * p.vy;
  if (edge < 3.5 && ((S.setup.clockOut && p.team === 'O') || (human && out > 1.2))) return 'oob';
  if ((toGoal > 0 && toGoal < 3.5) || (toMark > 0 && toMark < 3)) return 'reach';
  return 'dive';
}
function carrierDive(S, p, why) {
  if (p.down || p.inAir || p !== S.carrier) return false;
  const dir = p.team === 'O' ? 1 : -1, sp = Math.hypot(p.vx, p.vy);
  let fx, fy;
  if (why === 'oob') { const s = Math.sign(p.y) || 1; fx = 0.5 * dir; fy = 0.87 * s; }            // flying for the sideline, still gaining a little
  else if (why === 'reach') { fx = dir; fy = sp > 0.5 ? U.clamp(p.vy / sp, -0.3, 0.3) : 0; }     // square to the line he is reaching for
  else { [fx, fy] = sp > 0.5 ? [p.vx / sp, p.vy / sp] : p.face; }
  const n = Math.hypot(fx, fy) || 1; fx /= n; fy /= n;
  const v = Math.max(4, sp * 0.8) + 2.3;
  p.vx = fx * v; p.vy = fy * v; p.move = 'dive'; p.moveT = 0.5; p.inAir = true; p.vz = 2.6; p.z = 0.01; p.diveKind = why; p.diveT = S.t; p.moveCD = 1; S.diveEnd = true;
  S.msgs.push(why === 'reach' ? 'STRETCHES FOR IT!' : why === 'oob' ? 'DIVES OUT OF BOUNDS' : 'DIVE');
  return true;
}
// AI carriers dive too: reach when a tackler is about to stop him just short; dive out when the clock matters
function aiDive(S, p) {
  if (p.isUser || p.down || p.inAir || S.diveEnd || p !== S.carrier || S.phase !== 'live' || S.kind === 'fg' || S.kind === 'pat') return;
  let near = 99; for (const o of S.P) if (o.team !== p.team && !o.down && !o.eng) near = Math.min(near, Math.hypot(o.x - p.x, o.y - p.y));
  if (near > 1.7) return;
  const why = diveNeed(S, p, false); if (why === 'dive') return;
  if (p._diveChk === why) return; p._diveChk = why;   // one decision per situation, not a roll every frame
  if (U.chance(why === 'oob' ? 0.8 : 0.55 + 0.25 * nr(p.R.AWR))) carrierDive(S, p, why);
}
function endMove(S, p) {
  if (p.move === 'dive' && p === S.carrier && S.diveEnd) {
    const dir = p.team === 'O' ? 1 : -1, ext = p.diveKind === 'reach' ? 0.7 : 0.4;
    if (Math.abs(p.y) + FOOT >= PHY.HALFW) endPlay(S, 'oob', p.x + dir * 0.3);   // landed out of bounds: clock stops
    else endPlay(S, 'tackle', p.x + dir * ext);
  }
  else if (p.move === 'dive' && p !== S.carrier) fall(p, 'stomach', 0.7);
  p.move = null;
}

// 0 on Varsity / MP, 1 on Heisman (negative on Freshman): how much of the user-rusher help is taken away
function diffHs(S) { return U.clamp(((S.setup && S.setup.diff && S.setup.diff.ai) || 0) / 6, -0.7, 1); }
function passRushMove(S, p, kind, dx, dy) {
  if (p.moveCD > 0 || !p.eng) return;
  const e = p.eng, b = e.b;
  const hs = p.isUser ? Math.max(0, diffHs(S)) : 0;
  p.moveCD = 1.0 + 0.3 * hs; S.ev.rushMove = kind; rushTag(S, p, b, kind === 'finesse' ? 'swim' : 'bull');
  const blk = nr(b.R.PBK);
  let chance;
  if (kind === 'finesse') chance = 0.22 + 0.55 * nr(p.R.FMV) - 0.3 * blk + (e.t < 0.7 ? 0.1 : 0) + (hasAb(p, 'finesse') ? 0.12 : 0) + p.agi * 0.1;
  else chance = 0.18 + 0.5 * nr(p.R.PMV) * (0.6 + 0.6 * p.str) - 0.3 * nr(b.R.STR) * 0.8 + (hasAb(p, 'power') ? 0.12 : 0);
  chance -= 0.08 * hs;   // Heisman tackles have seen every move on tape
  if (U.chance(U.clamp(chance, 0.06, 0.85 - 0.2 * hs))) {
    shed(S, e, kind === 'finesse' ? 1 : 0.6);
    S.msgs.push(kind === 'finesse' ? 'SWIM — WON' : 'BULL RUSH — WON');
    if (kind === 'power') { b.vx -= 2.5; b.stun = 0.7; }
  } else { p.stun = 0.4 + 0.25 * hs; S.msgs.push('MOVE STOPPED'); }
}

// --------------------------------------------------------------------
//  AI — scrimmage
// --------------------------------------------------------------------
function aiScrimmage(S, p, dt) {
  if (S.phase !== 'live') return [0, 0, false];
  // v46: position-battle reps are live — the defense covers, rushes, pursues and tackles like in a game (they used to stand still)
  const b = S.ball, car = S.carrier;
  if (p.team === 'O' && S.play && S.play.seq && S.tr && !S.tr.done && p === b.holder) { const r = aiTrick(S, p, dt); if (r) return r; }
  if (p === car && !(p.slot === 'QB' && !S.thrown && !S.runPhase)) return aiCarrier(S, p);
  // a defender fooled by a fake keeps playing the kick until he reads it: rushers go for the punter / hold spot,
  // the return men turn and run back to set up the return
  if (p.team === 'D' && p.fakeFooled && S.play && S.play.fake && S.snapT != null && S.t - S.snapT < p.reactAt && p !== car && !p.eng) {
    if (p.assign && p.assign.type === 'rush') return [...toward(p, S.play.st === 'punt' ? S.los - 13 : S.los - 7, S.by, 0.1), true];
    if (S.play.st === 'punt') return [...toward(p, p.x + 10, p.y * 0.85, 0.5), true];
  }
  if (p.team === 'O') return aiOffense(S, p, dt);
  return aiDefense(S, p, dt);
}

function qbOf(S) { return S_get(S, 'QB', 'O'); }

function aiOffense(S, p, dt) {
  const car = S.carrier, play = S.play || S.setup.play, b = S.ball;
  // turnover: chase
  if (car && car.team === 'D') return pursue(S, p, car);
  if (b.st === 'lat' && S.lat) { if (p === S.lat.tgt) return arrive(p, { x: S.lat.px, y: S.lat.py }, Math.max(0.05, S.lat.t0 + S.lat.T - S.t)); if (S.lat.tgt.team === 'O') return aiBlockFor(S, p, S.lat.tgt); return pursue(S, p, S.lat.tgt); }
  if (b.st === 'loose') return [...toward(p, b.x, b.y, 0.3), true];
  if (play.seq && S.tr) { const r = aiTrick(S, p, dt); if (r) return r; }
  if (play.tush && S.tush && !S.tush.done) { const r = tushMove(S, p); if (r) return r; }
  // QB
  if (p.slot === 'QB') return aiQB(S, p, dt);
  // RB handoff / fake
  const te0 = S.t - (S.snapT || 0);
  if (p.pull && !p.pulled && S.hole && !S.thrown) { // pulling guard: run behind the line to the hole, then lead
    if (Math.abs(p.y - S.hole.y) < 1.4 || te0 > 1.6) p.pulled = true;
    else return [...toward(p, S.los - 1.4, S.hole.y, 0.2), true];
  }
  if (p.slot === 'RB' && play.toss && !p.meshDone) return [...toward(p, S.hole.x, S.hole.y + Math.sign(play.hole) * 2, 0.1), true];
  if (p.slot === 'RB' && play.rbDraw && te0 < 0.55) return [0, 0, false];
  if (p.slot === 'RB' && play.counter && te0 < 0.3) return [...toward(p, p.x + 0.5, p.y - Math.sign(play.hole) * 1.5, 0.1), false];
  if (p.slot === 'RB' && (p.handoff || p.paFake) && !p.meshDone) {
    const m = S.mesh, q = qbOf(S);
    const dq = U.dist(p, q);
    if ((dq < 1.3 && S.t - S.snapT > 0.35) || (S.t - S.snapT > 1.4 && (dq < 1.4 || !p.handoff || !(b.holder && b.holder.slot === 'QB')))) {
      p.meshDone = true; if (p.paFake && !p.handoff) { p.fakeT = S.t; p.fakeDur = 1.5; }   // v46 (render only): he folds over the fake and carries it out
      if (p.handoff && b.holder && b.holder.slot === 'QB') { if (exchangeFails(S, b.holder, p)) return [0, 0, false]; b.holder = p; S.carrier = p; S.runPhase = true; S.handT = S.t; }
    } else if (S.t - S.snapT > 1.4 && p.handoff) return [...toward(p, q.x, q.y, 0.1), true];   // late to the mesh: go get it (the ball is never handed across a gap)
    if (p.x < m.x - 0.2) return [...toward(p, m.x + 0.6, m.y, 0.05), true];
    const h = S.hole || { x: S.los + 2, y: m.y + 2 };
    return [...toward(p, h.x, h.y, 0.05), true];
  }
  // route runners
  if (S.thrown && S.pass && S.pass.target === p && b.st === 'air') { // run through the catch in stride
    const L = S.pass.land, tl = S.pass.t0 + S.pass.T - S.t, sp = Math.hypot(p.vx, p.vy), [ux, uy] = sp > 1 ? U.unit(p.vx, p.vy) : U.unit(L.x - p.x, L.y - p.y);
    return arrive(p, { x: L.x + ux * 0.5, y: L.y + uy * 0.5 }, Math.max(0.05, tl + 0.05));
  }
  // ball in the air to someone else: nearby receivers attack it, the rest block for the catch point
  if (S.thrown && S.pass && !S.pass.away && b.st === 'air' && S.pass.target !== p && (p.route || p.role === 'WR' || p.role === 'TE' || p.slot === 'RB') && !['C', 'LG', 'RG', 'LT', 'RT'].includes(p.slot)) {
    const L = S.pass.land, tl = S.pass.t0 + S.pass.T - S.t;
    if (Math.hypot(L.x - p.x, L.y - p.y) < 8.5) return arrive(p, { x: L.x - 0.6, y: L.y + (p.y > L.y ? 0.9 : -0.9) }, tl);
    if (p.route) return runRoute(S, p); // no blocking downfield while the ball is in the air (that's OPI)
    return [0, 0, false];
  }
  if (car && car.team === 'O' && car !== p && (S.runPhase || S.caught)) return aiBlockFor(S, p, car);
  if (p.route && !(play.type === 'run')) return runRoute(S, p);
  if (p.paFake && p.meshDone) return [...toward(p, S.los + 2, p.y + 3, 1), false];
  // linemen / blockers
  if (play.type === 'run' || S.runPhase) return aiRunBlock(S, p);
  return aiPassPro(S, p);
}

function runRoute(S, p) {
  const r = p.route; if (!r) return [0, 0, false];
  // press jam at the line
  for (const d of S.P) if (d.team === 'D' && d.pressT > 0 && d.assign && d.assign.tgt === p.slot && U.dist(d, p) < 1.6 && S.t - S.snapT < 0.9) {
    const win = nr(p.R.RLS) + (hasAb(p, 'release') ? 0.2 : 0) - nr(d.R.PRS) - (hasAb(d, 'press') ? 0.2 : 0);
    if (!p.jamDone) { p.jamDone = true; if (win < U.rand(-0.35, 0.35)) { p.stun = 0.35 + 0.3 * U.rand(); S.msgs.push(d.isUser ? 'JAM!' : ''); } }
  }
  const pt = r.pts[Math.min(p.ri, r.pts.length - 1)];
  if (p.ri < r.pts.length && U.hyp(pt[0] - p.x, pt[1] - p.y) < 1.1) p.ri++;
  const inEZ = p.x > 99.5 || (p.ri >= r.pts.length && r.ez);
  if (inEZ && (p.ri >= r.pts.length || p.x + 3 > EZ_BACK)) { const s = ezSpot(S, p); return [...toward(p, s.x, s.y, 0.6), Math.hypot(s.x - p.x, s.y - p.y) > 2]; }
  if (p.ri >= r.pts.length) {
    if (r.stop) { // settle, work back to the QB a hair
      const q = qbOf(S); const [ux, uy] = U.unit(q.x - p.x, q.y - p.y);
      return [ux * 0.15, uy * 0.15, false];
    }
    const a = r.pts[r.pts.length - 1], z = r.pts.length > 1 ? r.pts[r.pts.length - 2] : [S.los, p.startY];
    const [ux, uy] = U.unit(a[0] - z[0], a[1] - z[1]);
    let ty = p.y + uy * 5; if (Math.abs(ty) > PHY.HALFW - 1.5) return [p.x + 3 > EZ_BACK ? 0 : 1, 0, true];
    if (p.x + ux * 3 > EZ_BACK) { const s = ezSpot(S, p); return [...toward(p, s.x, s.y, 0.6), true]; }
    return [ux, uy, true];
  }
  const [ux, uy] = U.unit(pt[0] - p.x, pt[1] - p.y);
  return [ux, uy, true, 0.35 * nr(p.R.RTE)];
}

function rushersOf(S) { return S.P.filter((d) => d.team === 'D' && d.assign && d.assign.type === 'rush' && !d.down); }

function aiPassPro(S, p) {
  const q = qbOf(S);
  if (p.stun > 0) return [0, 0, false];
  let best = null, bd = 1e9;
  for (const d of rushersOf(S)) {
    if (d.eng || d.shedCD > 0.2) continue;
    const lane = Math.abs(d.y - p.startY);
    const sc = lane * 1.4 + Math.abs(d.x - p.x) * 0.7;
    if (lane < 4.5 && sc < bd) { bd = sc; best = d; }
  }
  if (!best) { // help: drift to set point
    return [...toward(p, p.startX - 1.6, p.startY, 0.6), false];
  }
  const [ux, uy] = U.unit(q.x - best.x, q.y - best.y);
  const tx = best.x + ux * (best.rad + p.rad + 0.05), ty = best.y + uy * (best.rad + p.rad + 0.05);
  tryEngage(S, p, best);
  return [...toward(p, tx, ty, 0.3), true];
}
function aiRunBlock(S, p) {
  if (p.stun > 0) return [0, 0, false];
  let best = null, bd = 1e9;
  for (const d of S.P) {
    if (d.team !== 'D' || d.eng || d.down || d.shedCD > 0.2) continue;
    const dx = d.x - p.x; if (dx < -1.5 || dx > 9) continue;
    const sc = Math.abs(d.y - p.y) * 1.5 + dx;
    if (Math.abs(d.y - p.y) < 4.5 && sc < bd) { bd = sc; best = d; }
  }
  if (!best) return [1, 0, true];
  tryEngage(S, p, best);
  return [...toward(p, best.x - 0.4, best.y, 0.2), true];
}
function aiBlockFor(S, p, car) {
  // open-field: block the defender most threatening to the carrier
  let best = null, bd = 1e9;
  for (const d of S.P) {
    if (d.team === car.team || d.eng || d.down) continue;
    const dc = U.dist(d, car); const dp = U.dist(d, p);
    if (dp > 8) continue;
    const sc = dc + dp * 0.5; if (sc < bd) { bd = sc; best = d; }
  }
  if (!best) return [...toward(p, car.x + (car.team === 'O' ? 3 : -3), car.y, 1), true];
  tryEngage(S, p, best);
  const mx = (best.x + car.x) / 2, my = (best.y + car.y) / 2;
  return [...toward(p, U.lerp(best.x, mx, 0.3), U.lerp(best.y, my, 0.3), 0.2), true];
}

function aiQB(S, p, dt) {
  const play = S.play, b = S.ball;
  if (play.kneel) return [0, 0, false];
  if (S.thrown && S.pass && S.pass.target === p && b.st === 'air') { const L = S.pass.land, tl = S.pass.t0 + S.pass.T - S.t; return arrive(p, { x: L.x + 0.3, y: L.y }, Math.max(0.05, tl + 0.05)); }   // trick play: the QB is the receiver
  if (b.holder !== p && p.route && p.route.path) { if (p.ri < p.route.pts.length) return runRoute(S, p); return [0, 0, false]; }
  if (b.holder !== p) {
    if (play.type === 'run' && S.mesh && !S.handT) return [...toward(p, S.mesh.x - 0.4, S.mesh.y - 0.95, 0.2), false];
    return [0, 0, false];
  }
  if (play.type === 'run' && play.carrier === 'RB') {
    const rb = S_get(S, 'RB', 'O');
    if (play.toss && S.t - S.snapT > 0.28 && b.holder === p && rb && !S.lat) { lateral(S, p, rb, { toss: true }); S.msgs.push('TOSS'); return [0, 0, false]; }   // the ball is pitched: it flies, the back tracks and catches it
    // the mesh never happened (back got knocked off his path): hand it over only when he's actually there; if he's
    // stranded more than an arm's length away, pitch it to him (a real toss that flies) — the ball never jumps
    if (S.t - S.snapT > 1.6 && b.holder === p && !S.lat && rb && !rb.down) {
      const d = U.dist(p, rb);
      if (d <= 1.4) { if (exchangeFails(S, p, rb)) return [0, 0, false]; b.holder = rb; S.carrier = rb; S.runPhase = true; S.handT = S.t; rb.meshDone = true; }
      else if (d < 9 && (p.x - rb.x) * (p.team === 'O' ? 1 : -1) > -0.3) { lateral(S, p, rb, { toss: true }); S.msgs.push('PITCH'); return [0, 0, false]; }
      else if (S.t - S.snapT > 2.4) { S.runPhase = true; S.scrambleT = S.scrambleT || S.t; }   // nobody to give it to: the QB keeps it
      return [...toward(p, rb.x, rb.y, 0.2), false];
    }
    return [...toward(p, S.mesh.x - 0.4, S.mesh.y - 0.95, 0.2), false];
  }
  if (play.option && !S.optionDone) {
    const rb = S_get(S, 'RB', 'O'), te = S.t - S.snapT;
    if (te > 0.55) { S.optionDone = true; if (U.chance(S.user && S.user.slot === 'RB' ? 0.7 : 0.5)) { b.holder = rb; S.carrier = rb; S.runPhase = true; S.handT = S.t; S.msgs.push('GIVE'); return [0, 0, false]; } S.msgs.push('QB KEEPS'); }
    return [...toward(p, S.mesh.x - 0.4, S.mesh.y - 0.95, 0.2), false];
  }
  if (play.draw && S.t - S.snapT < 0.6) return [...toward(p, S.los - 6.5, S.by, 0.3), false];
  if (play.type === 'run' && play.carrier === 'QB') { S.runPhase = true; return aiCarrier(S, p); }
  // pass
  const te = S.t - S.snapT;
  let tx = S.los - (play.depth || 7.2), ty = S.by;
  if (play.boot && te > 0.7) { tx = S.los - 6; ty = S.by + 8 * (play.flip ? -1 : 1); }
  else if (play.pa && te < 0.7) { tx = S.los - 5.4; ty = S.by + 0.6; }
  const pressure = nearestOpp(S, p);
  if (pressure.d < 2.4) S.ev.pressure = true;
  if (S.grasp && S.grasp.c === p && !p.isUser && !S.thrown && !S.grasp.ai) {   // v38: the CPU passer in the grasp: throw it or eat it
    S.grasp.ai = true; const goFor = U.chance(0.3 + 0.35 * nr(p.R.AWR) + (S.setup.gameday ? 0.1 : 0));
    if (goFor) { const L = (play.read || []).concat(play.routes && play.routes.RB && play.routes.RB !== 'block' ? ['RB'] : []).map((sl) => S_get(S, sl, 'O')).filter((r) => r && !r.down);
      let best = null, bo = -9; for (const r of L) { const o = openness(S, p, r); if (o > bo) { bo = o; best = r; } }
      if (best) { throwPass(S, p, best, 0.6, [0, 0]); return [0, 0, false]; } }
  }
  // AI throw decision (not used when user is QB)
  const hs = Math.max(0, diffHs(S)), hold = (S.deUser ? 0.6 * (1 - 0.65 * hs) : 0) + (S.setup.qbHold || 0);   // qbHold: pass-rush drills give the rusher time to win the rep
  if (!p.isUser && !S.thrown && te > play.drop + hold) {
    const lim = 1.9 - Math.min(1.1, (te - play.drop - hold) * (S.deUser ? 0.4 + 0.2 * hs : 0.6)) - (pressure.d < 2 ? (S.deUser ? 0.5 + 0.3 * hs : 0.8) : 0);   // Heisman QBs feel the rusher and get it out
    let order = play.read.slice(); if (play.routes.RB && play.routes.RB !== 'block') order.push('RB');
    const userTgt = S.user && S.user.team === 'O' && order.includes(S.user.slot) ? S.user.slot : null;
    // practice drills: every ball goes to one receiver (your WR, or the man you're covering) once his route is up
    if (S.setup.forceTarget && !S.thrown) { const ft = S_get(S, S.setup.forceTarget, 'O'); if (ft && !ft.down && (te > play.drop + 0.85 || pressure.d < 1.5)) { throwPass(S, p, ft, 0.78, [0, 0]); return [0, 0, false]; } return [...toward(p, p.x, p.y, 0.3), false]; }
    if (userTgt && S.setup.targetBias && !S.biasDone) { S.biasDone = true; if (U.chance(S.setup.targetBias)) order = [userTgt, ...order.filter((s) => s !== userTgt)]; }
    const miss = 0.22 * (1 - nr(p.R.AWR)) * (S.setup.gameday ? 1.3 : 1);
    if (S.setup.gameday && !S._gdLim) { S._gdLim = true; S.gdForce = U.chance(0.25); } // forces a throw into a tight window
    if (userTgt && S.callBall != null && S.t - S.callBall < 1.8 && !S.user.down) {
      const o = openness(S, p, S.user);
      if (o > lim - 1.3) { throwPass(S, p, S.user, o > 4 ? 0.55 : 0.85, [0, 0]); return [0, 0, false]; }
      if (!S.callRolled) { S.callRolled = true; if (U.chance(0.3 + (S.setup.targetBias || 0) * 0.35)) { S.msgs.push('QB FORCES IT TO YOU'); throwPass(S, p, S.user, 0.8, [0, 0]); return [0, 0, false]; } }
    }
    for (const slot of order) {
      const r = S_get(S, slot, 'O'); if (!r || r.down) continue;
      if (U.chance(miss * 0.15)) continue; // missed read this tick
      const open = openness(S, p, r) - (r.x - S.los > 16 ? 0.9 : 0); // HS QBs are careful with deep shots
      if (open > lim - (S.gdForce ? 0.8 : 0)) { throwPass(S, p, r, open > 4 ? 0.55 : 0.85, [0, 0]); return [0, 0, false]; }
    }
    if (te > 4.2 || (pressure.d < 1.3 && te > play.drop + 0.3 && U.chance(0.04))) { throwAway(S, p); return [0, 0, false]; }
  }
  if (pressure.d < 2.2) { // step up / escape
    const [ux, uy] = U.unit(p.x - pressure.p.x, p.y - pressure.p.y);
    return [ux * 0.4 + 0.5, uy, true];
  }
  return [...toward(p, tx, ty, 0.5), false];
}

function openness(S, qb, r) {
  const d = U.dist(qb, r), T = d / 21 + 0.15;
  const px = r.x + r.vx * T, py = r.y + r.vy * T;
  let best = 99;
  for (const o of S.P) {
    if (o.team !== 'D' || o.down) continue;
    const dd = Math.hypot(o.x + o.vx * T * 0.6 - px, o.y + o.vy * T * 0.6 - py) - o.maxSpd * T * 0.2;
    if (dd < best) best = dd;
  }
  // also avoid throwing into defenders in the lane
  return best + (px - S.los > 15 ? -0.4 : 0.2);
}
function nearestOpp(S, p) {
  let best = { d: 99, p: null };
  for (const o of S.P) if (o.team !== p.team && !o.down && !o.eng) { const d = U.dist(o, p); if (d < best.d) best = { d, p: o }; }
  return best;
}

// Ball-carrier AI: sample directions, score downfield gain vs threat
function aiCarrier(S, p) {
  const dir = p.team === 'O' ? 1 : -1;
  if (S.kind === 'scrimmage' || S.kind === 'kickoff') {
    markTrailers(S, p, dir);
    const th0 = nearestOpp(S, p);
    if (!p.isUser && !S.latTried && th0.d < 1.45 && (S.runPhase || S.caught || S.intBy || S.kind === 'kickoff')) {
      const tgt = trailerFor(S, p);
      if (tgt) {
        S.latTried = true;
        const userCall = tgt.isUser && S.callLat != null && S.t - S.callLat < 2;
        const pr = userCall ? 0.6 : S.setup.desperate ? 0.45 : 0.055;
        if (U.chance(pr)) { lateral(S, p, tgt); return [dir, 0, true]; }
      }
    }
  }
  if (S.hole && p.team === 'O' && S.runPhase && S.t - (S.handT || 0) < 0.9 && p.x < S.los + 0.5) {
    return [...toward(p, S.hole.x + 1, S.hole.y, 0.2), true];
  }
  let best = -1e9, bx = dir, by = 0;
  for (let i = -6; i <= 6; i++) {
    const a = i * 0.24; const cx = Math.cos(a) * dir, cy = Math.sin(a);
    let sc = cx * dir * 2.2;
    for (const k of [2.5, 5]) {
      const qx = p.x + cx * k, qy = p.y + cy * k;
      if (Math.abs(qy) > PHY.HALFW - 1) sc -= 3;
      for (const o of S.P) {
        if (o.team === p.team || o.down || o.eng) continue;
        const dd = Math.hypot(o.x - qx, o.y - qy);
        sc -= (k === 2.5 ? 7 : 3) / (0.6 + dd * dd);
      }
    }
    sc += nr(p.R.BCV) * 0.3 * Math.cos(a);
    if (sc > best) { best = sc; bx = cx; by = cy; }
  }
  // AI moves (for AI carriers)
  const th = nearestOpp(S, p);
  if (th.d < 2.2 && p.moveCD <= 0 && !p.inAir && p.move !== 'dive' && U.chance(0.025)) {
    const r = Math.random();
    if (r < 0.4 * nr(p.R.JKM)) { p.vy += Math.sign(p.y - th.p.y || 1) * 3.5; p.vx *= 0.6; p.move = 'juke'; p.moveT = 0.35; p.moveCD = 1; }
    else if (r < 0.7) { p.move = 'stiff'; p.moveT = 0.6; p.moveCD = 1; S.ev.stiffs = (S.ev.stiffs || 0) + 1; }
    else { p.move = 'truck'; p.moveT = 0.5; p.moveCD = 1; }
  }
  return [bx, by, true];
}

function aiDefense(S, p, dt) {
  const car = S.carrier, b = S.ball, te = S.t - (S.snapT || 0);
  if (car && car.team === 'D') return aiBlockFor(S, p, car); // we intercepted -> block
  if (b.st === 'loose') return [...toward(p, b.x, b.y, 0.2), true];
  if (b.st === 'lat' && S.lat) { if (S.lat.tgt.team === 'D') { if (p === S.lat.tgt) return [...toward(p, S.lat.px, S.lat.py, 0.2), true]; return aiBlockFor(S, p, S.lat.tgt); } return pursue(S, p, S.lat.tgt); }
  const A = p.assign || { type: 'rush' };
  // ball in the air: break on it
  if (b.st === 'air' && S.pass && !S.pass.away) {
    const pdv = S.pass.thrower && S.pass.thrower.isUser ? passD(S) : 1;
    const react = (0.12 + 0.35 * (1 - nr(p.R.AWR)) - (hasAb(p, 'burst') ? 0.08 : 0)) / (1 + 0.5 * (pdv - 1));
    if (S.t - S.pass.t0 > react) {
      const L = S.pass.land, dl = Math.hypot(L.x - p.x, L.y - p.y), tl = S.pass.t0 + S.pass.T - S.t;
      if (pdv > 1 && tl > 0.3) p.burst = Math.max(p.burst, 0.1 * (pdv - 1)); // closing speed on the ball
      const deepS = p.role === 'S' && S.pass.T > 1.4; // safeties read the QB and run to the deep ball
      if (dl < p.maxSpd * Math.max(0.3, tl) * (0.9 + 0.15 * pdv + (deepS ? 0.2 : 0)) + 3 + (deepS ? 4 : 0) || (A.type === 'man' && A.tgt === S.pass.target.slot)) return arrive(p, { x: Math.min(L.x + 0.9, 109.4), y: U.clamp(L.y, -PHY.HALFW + 0.6, PHY.HALFW - 0.6) }, tl - 0.05); // v36: a ball landing out of bounds is played from inside the line; undercut / get in front of the catch point
    }
  }
  // QB scramble: defenders who see it come up to the QB
  if (car && car.slot === 'QB' && !S.thrown && S.scrambleT != null) {
    const react = 0.12 + 0.4 * (1 - nr(p.R.AWR)) - (hasAb(p, 'read') ? 0.08 : 0);
    const deepStay = A.type === 'zone' && A.deep && car.x < S.los - 0.5 && U.dist(p, car) > 14;
    if (S.t - S.scrambleT > react && !deepStay) return pursue(S, p, car);
  }
  if (A.type === 'spy') { const q = qbOf(S); if (car && car.slot === 'QB' && (car.x > S.los - 0.5 || S.scrambleT != null)) return pursue(S, p, car); if (car && car.slot !== 'QB' && te > p.reactAt) return pursue(S, p, car); return [...toward(p, S.los + 4.5, q.y, 0.3), true]; }
  const qbRun = S.play && S.play.type === 'run' && S.play.carrier === 'QB';
  let runRead = car && (car.slot !== 'QB' || S.caught || (qbRun ? te > (A.type === 'rush' ? 0.4 : S.play.draw ? 1.1 : 0.85) : car.x > S.los + 0.5));
  // trick passes: a disciplined defender keeps his man / his deep zone even though somebody else is carrying it
  if (runRead && S.play && S.play.seq && S.play.type === 'pass' && !S.thrown && !S.caught && !S.runPhase && A.type !== 'rush') { if (p.bite == null) p.bite = U.chance((A.deep ? 0.3 : 0.62) - 0.35 * nr(p.R.PRC || p.R.AWR)); if (!p.bite) runRead = false; }
  // coverage players are slow to notice a QB scramble (eyes on receivers)
  // trick runs (reverses, laterals): the force players keep leverage at the line instead of chasing into the backfield
  if (runRead && te > p.reactAt && S.play && S.play.seq && car.x < S.los - 0.5 && (p.role === 'CB' || p.role === 'S') && U.dist(p, car) > 3.5) return [...toward(p, Math.max(S.los + 1.2, Math.min(p.x, S.los + 4)), car.y + Math.sign(car.vy || car.y || 1) * 2.5, 0.2), true];
  if (runRead && te > p.reactAt) return pursue(S, p, car);
  if (A.type === 'rush' && A.delay && te < A.delay && !runRead && !S.thrown) { const q = qbOf(S); return [...toward(p, S.los + 3.2, q ? q.y : S.by, 0.4), false]; }   // delayed blitz: sit, then go
  if (A.type === 'rush') {
    const tgt = car || qbOf(S);
    if (!tgt) return [1, 0, true];
    if (p.role === 'DE' && tgt.slot === 'QB' && !S.runPhase && p.x > tgt.x + 1.5) { // speed rush: get the edge, then bend to the QB
      const side = Math.sign(p.y - S.by) || 1, bend = 0.4 + 0.5 * p.agi;
      if (Math.abs(p.y - tgt.y) < 3.5 && p.x > tgt.x + 3.2) return [...toward(p, tgt.x + 1.2, tgt.y + side * (3.6 - bend), 0.1), true];
    }
    // rush lane: go around blockers slightly
    return [...toward(p, tgt.x, tgt.y, 0.1), true];
  }
  if (A.type === 'man') {
    const r = S_get(S, A.tgt, 'O');
    if (!r) return [0, 0, false];
    (S.claim = S.claim || {})[r.slot] = { by: p, t: S.t };
    if (!r.route && te > 0.8) return pursue(S, p, car || qbOf(S)); // man is blocking -> help
    const lagN = Math.round(Math.max(0, p.manDelay || 0.15) / PHY.DT) * 2;
    const h = r.hist, n = h.length;
    const lvx = n > lagN + 2 ? h[n - 2 - lagN] : r.vx, lvy = n > lagN + 2 ? h[n - 1 - lagN] : r.vy;
    const beaten = r.x > p.x + 0.5;
    const cushion = beaten ? 2.5 : te < 1.2 && p.role !== 'LB' ? 1.6 : 0.8;
    const inside = Math.sign(S.by - r.y) * 0.6 * (S.adjApplied && S.adjApplied.lev === 'out' ? -1 : 1);
    const tx = r.x + lvx * 0.35 + cushion, ty = r.y + lvy * 0.35 + inside;
    return [...toward(p, tx, ty, 0.5), true];
  }
  if (A.type === 'zone') {
    let threat = null, td = 1e9;
    for (const r of S.P) {
      if (r.team !== 'O' || !r.route) continue;
      if (!A.deep && r.x > A.x + 5) continue; // underneath defenders pass vertical routes off to the deep zone
      const cl = S.claim && S.claim[r.slot]; if (cl && cl.by !== p && S.t - cl.t < 0.05 && U.dist(cl.by, r) < 4 && (!A.deep || (cl.by.assign && cl.by.assign.deep))) continue; // already covered (one man per receiver)
      const d = Math.hypot(r.x - A.x, r.y - A.y);
      const rad = (A.deep ? 16 : 9) * (0.8 + 0.4 * nr(p.R.ZCV)); // better zone defenders see more of their area
      if (d < rad) { const sc = A.deep ? -r.x + 0.6 * Math.abs(r.y - A.y) : d; if (sc < td) { td = sc; threat = r; } }
    }
    let tx = A.x, ty = A.y;
    // match: a receiver who stems vertically through this zone gets carried man-to-man (3 Match / Quarters / Palms)
    if (A.match && threat && te > 0.9 && threat.x > S.los + (A.deep ? 9 : 6) && threat.vx > 2.5 && U.dist(p, threat) < (A.deep ? 9 : 6)) { p.assign = { type: 'man', tgt: threat.slot, matched: true }; p.manDelay = 0.05; return [...toward(p, threat.x + 1.2, threat.y, 0.5), true]; }
    if (threat) (S.claim = S.claim || {})[threat.slot] = { by: p, t: S.t };
    if (threat) {
      if (A.deep) { tx = Math.max(A.x - 3, threat.x + 6); ty = U.lerp(A.y, threat.y, 0.8); }
      else { const q = qbOf(S); const [ux, uy] = U.unit(q.x - threat.x, q.y - threat.y); const cush = 2.2 - 1.0 * nr(p.R.ZCV); tx = threat.x + ux * cush; ty = threat.y + uy * cush; }
    }
    if (te < 0.4 && !A.deep) return [0, 0, false];
    return [...toward(p, tx, ty, 0.8), A.deep || threat != null || Math.abs(p.x - tx) > 3];
  }
  return [0, 0, false];
}

// move so as to arrive at point L in tl seconds (track the ball instead of overrunning it)
function arrive(p, L, tl) {
  const dx = L.x - p.x, dy = L.y - p.y, d = Math.hypot(dx, dy);
  if (d < 0.15) return [0, 0, false];
  const need = d / Math.max(0.08, tl);
  const m = U.clamp(need / p.maxSpd, 0.15, 1);
  return [dx / d * m, dy / d * m, true];
}
function pursue(S, p, c) {
  if (!c) return [0, 0, false];
  // true intercept course: solve |c + v t - p| = s t  (pursuit angle quality scales with PUR)
  const rx = c.x - p.x, ry = c.y - p.y, s = p.maxSpd * 0.97;
  const a = c.vx * c.vx + c.vy * c.vy - s * s, b = 2 * (rx * c.vx + ry * c.vy), cc = rx * rx + ry * ry;
  let t = 0;
  if (Math.abs(a) < 1e-6) t = b < 0 ? -cc / b : 0; else { const disc = b * b - 4 * a * cc; if (disc >= 0) { const t1 = (-b - Math.sqrt(disc)) / (2 * a), t2 = (-b + Math.sqrt(disc)) / (2 * a); t = Math.min(...[t1, t2].filter((x) => x > 0), 3); if (!isFinite(t)) t = 0; } }
  t = Math.min(t, 2.5) * (0.6 + 0.4 * nr(p.R.PUR));
  const tx = c.x + c.vx * t, ty = c.y + c.vy * t;
  return [...toward(p, tx, ty, 0.05), true];
}

// --------------------------------------------------------------------
//  Blocking
// --------------------------------------------------------------------
function tryEngage(S, b, r) {
  if (b.eng || r.eng || r.shedCD > 0 || b.stun > 0 || r === S.carrier || r.down || b.down) return;
  if (S.tr && !S.tr.done && ((b.route && b.route.path) || (r.route && r.route.path))) return;   // the men in a trick-play chain aren't blocking or being blocked
  if (U.dist(b, r) < b.rad + r.rad + 0.28) {
    // a downfield block from behind (defender running away from the blocker toward the ball): illegal block in the back / clipping
    const car = S.carrier, downfield = S.kind === 'kickoff' || S.kind === 'punt' ? !!car : (S.kind === 'scrimmage' && car && car.team === b.team && (S.runPhase || S.caught || car.slot !== 'QB') && b.x > S.los + 1);
    const rs = Math.hypot(r.vx, r.vy);
    if (downfield && rs > 2 && !b.ibbChk) { const [ux, uy] = U.unit(b.x - r.x, b.y - r.y); if ((ux * r.vx + uy * r.vy) / rs < -0.55) { b.ibbChk = true; maybeFlag(S, S.kind === 'kickoff' ? 'kbib' : 'ibb', b, 1, { spot: b.x }) || maybeFlag(S, 'clip', b, 1, { spot: b.x }); } }
    const e = { b, r, t: 0 }; b.eng = e; r.eng = e; S.engs.push(e);
    sfx(S, 'pop', { x: r.x, v: 0.5 + Math.abs(b.vx - r.vx) * 0.08 });
  }
}
// fouls: id is a key of PEN.CAT; p is the player who committed it. The ref only throws the flag when the situation exists (callers check it).
// real coverage contact between a route runner and a defender (from the collision solver):
//  before the throw, beyond 5 yards -> illegal contact / holding evidence; while the ball is in the air and before it
//  arrives -> pass interference evidence, unless the defender is playing the ball (turned, looking, going for it)
function coverContact(S, a, b, force) {
  const o = a.team === 'O' ? a : b, d = a.team === 'O' ? b : a;
  if (!S.snapT || o.role === 'OL' || o.slot === 'QB' || o === S.carrier || d === S.carrier) return;
  const [nx, ny] = U.unit(o.x - d.x, o.y - d.y), dIn = d.vx * nx + d.vy * ny, oIn = -(o.vx * nx + o.vy * ny);   // who drove into whom
  const dir = o.team === 'O' ? 1 : -1, depth = (o.x - S.los) * dir;
  if (!S.thrown && S.ball.st !== 'air') {
    if (S.carrier && S.carrier.slot !== 'QB') return;   // run play: blocking/tackling, not coverage
    if (depth > 5 && dIn > oIn && (!S.icC || force > S.icC.force)) S.icC = { d, o, depth, force, t: S.t };
    return;
  }
  const P = S.pass; if (!P || P.away || P.ko || S.ball.st !== 'air') return;
  const tl = P.t0 + P.T - S.t; if (tl < 0.07) return;   // simultaneous arrival: incidental, legal
  const L = P.land; if (Math.hypot(L.x - o.x, L.y - o.y) > 5 && P.target !== o) return;   // not near the throw
  const tb = Math.hypot(L.x - d.x, L.y - d.y) || 1, look = d.face ? (d.face[0] * (L.x - d.x) + d.face[1] * (L.y - d.y)) / tb : 0;
  const playBall = !d.noLook && look > 0.45 && tl < 0.5;
  const rec = { d, o, force, t: S.t, tl, playBall, init: oIn > dIn + 0.6 ? 'O' : 'D', behind: (d.vx * (o.vx || 0) + d.vy * (o.vy || 0)) > 0 && look < 0.2 };
  if (!S.piC || force > S.piC.force) S.piC = rec;
  if (rec.init === 'D' && !playBall) { o.vx *= 0.8; o.vy *= 0.8; o.piHit = S.t; }   // knocked off his route
  d.contactT = S.t; d.contactWith = o;
}
function flag(S, id, p, o) {
  if (typeof PEN === 'undefined' || !PEN.CAT[id] || S.setup.practice || S.setup.noPen) return null;
  const c = PEN.CAT[id], by = (o && o.by) || (p ? p.team : (c.side === 'K' ? 'O' : c.side === 'R' ? 'D' : c.side));
  S.flags = S.flags || []; if (S.flags.some((f) => f.id === id && f.by === by)) return null;
  const f = Object.assign({ id, by, num: p ? p.num : null, player: p && p.name ? p.name : '', slot: p ? p.slot : null, t: S.t, post: c.ph === 'post', spot: p ? p.x : S.los }, o || {});
  S.flags.push(f);
  throwFlag(S, id, p, c);
  if (c.ph !== 'pre') { S.msgs.push(c.ph === 'post' ? '🚩 FLAG AFTER THE PLAY' : '🚩 FLAG ON THE PLAY'); sfx(S, 'flag', {}); }
  return f;
}
// the visible side of a foul: the official nearest the foul throws a yellow flag that arcs to the spot, and the offender
// acts it out (false start lurch, a defender jumping the neutral zone, the grab on a hold, the arm bar on interference)
const FOUL_ACT = { fs: 'lurch', enc: 'jump', nzi: 'jump', doff: 'jump', oh: 'grab', dh: 'grab', icon: 'grab', hc: 'grab', fm: 'grab', fmO: 'grab', dpi: 'arm', opi: 'push', rtp: 'late', ur: 'shove', urO: 'shove' };
function throwFlag(S, id, p, c) {
  if (S.kind !== 'scrimmage' && !p) return;
  const los = S.los != null ? S.los : 0, by = S.by || 0, HW = PHY.HALFW;
  const offs = [{ x: los - 11, y: by, z: 1.9, w: 'R' }, { x: los + 6, y: by * 0.5, z: 1.9, w: 'U' }, { x: los, y: HW + 1.6, z: 1.9, w: 'HL' }, { x: los, y: -HW - 1.6, z: 1.9, w: 'LJ' }, { x: los + 22, y: 0, z: 1.9, w: 'BJ' }];
  const tx = p ? p.x : los, ty = p ? p.y : by;
  // pre-snap fouls belong to the wing officials on the line; everything else to whoever is closest
  const pool = c.ph === 'pre' ? offs.slice(2, 4) : offs;
  let o = pool[0], od = 1e9; for (const q of pool) { const d = Math.hypot(q.x - tx, q.y - ty); if (d < od) { od = d; o = q; } }
  const T = 0.75;
  (S.flagObjs = S.flagObjs || []).push({ id, t0: S.t + (c.ph === 'pre' ? 0.15 : 0.25), fx: o.x, fy: o.y, fz: o.z, tx: tx + U.rand(-0.8, 0.8), ty: ty + U.rand(-0.8, 0.8), T, spin: U.rand(-9, 9), who: o.w });
  if (!p) return;
  p.foulId = id; p.foulT = S.t; p.foulAct = FOUL_ACT[id] || null;
  const dir = p.team === 'O' ? 1 : -1;
  if (id === 'fs') { p.vx += 3.6 * dir; const d = S.P.filter((q) => q.team !== p.team && Math.abs(q.x - los) < 2.5).sort((a, b) => Math.abs(a.y - p.y) - Math.abs(b.y - p.y))[0]; if (d) { d.vx -= 1.6 * dir; d.foulAct = 'flinch'; d.foulT = S.t; } }
  if (id === 'enc' || id === 'nzi') { p.vx += 4.6 * dir; const ol = S.P.filter((q) => q.team !== p.team && q.role === 'OL').sort((a, b) => Math.abs(a.y - p.y) - Math.abs(b.y - p.y))[0]; if (ol && id === 'enc') { ol.vx += 1.4 * dir; ol.foulAct = 'flinch'; ol.foulT = S.t; } }
  if (id === 'doff') p.vx += 3.2 * dir;
  if (id === 'ur' || id === 'urO') { const v = S.P.filter((q) => q.team !== p.team).sort((a, b) => U.dist(a, p) - U.dist(b, p))[0]; if (v) { const [ux, uy] = U.unit(v.x - p.x, v.y - p.y); p.vx += ux * 2.5; p.vy += uy * 2.5; v.vx += ux * 2; v.vy += uy * 2; p.foulOn = v; } }
  if (!p.foulOn) { const v = S.P.filter((q) => q.team !== p.team && !q.down).sort((a, b) => U.dist(a, p) - U.dist(b, p))[0]; p.foulOn = v && U.dist(v, p) < 2.5 ? v : null; }
}
// roll one opportunity for foul `id` by player p (probability from the catalog x ratings x team discipline x level)
function maybeFlag(S, id, p, mult, o) {
  if (typeof PEN === 'undefined' || S.setup.practice || S.setup.noPen) return null;
  const side = (o && o.by) || (p ? p.team : PEN.CAT[id].side);
  return U.chance(PEN.prob(S, id, p, side, mult)) ? flag(S, id, p, o) : null;
}
// ineligible-downfield depth by rule book
function idpLimit(S) { return S.setup.level === 'nfl' ? 1 : S.setup.level === 'hs' ? 2 : 3; }
// animation tag (render only, no RNG, no gameplay effect): which hand-fighting move the 3D rusher shows, and from which side
function rushTag(S, r, b, k) {
  if (r.rushAnim && S.t - r.rushAnim.t < 0.15) return; const fac = r.face || [1, 0], side = Math.sign((b.x - r.x) * -fac[1] + (b.y - r.y) * fac[0]) || 1;
  r.rushAnim = { k: k || ['swim', 'rip', 'club', 'bull', 'spin'][(((r.num || 0) * 31 + Math.floor(S.t * 10)) % 5 + 5) % 5], t: S.t, side };
}
function shed(S, e, burst) {
  const { b, r } = e;
  if (S.phase === 'live' && !r.down && !b.down) rushTag(S, r, b, null); b.beatT = S.t;
  // beaten blocker grabs: holding (more likely for weak blockers late in the rep, near the ball)
  if (b.team === 'O' && S.kind === 'scrimmage' && e.t > 0.6 && !S.thrown && S.phase === 'live') {
    const tgt = S.carrier || qbOf(S), close = tgt && U.dist(r, tgt) < 4;
    if (close) maybeFlag(S, 'oh', b, 1, { spot: b.x });
  } b.eng = null; r.eng = null; S.engs = S.engs.filter((x) => x !== e);
  sfx(S, 'pop', { x: r.x, v: 0.45 });
  r.shedCD = 0.9; b.stun = Math.max(b.stun, 0.45); if (b.isUser && b.team === 'O') S.ev.olBeat = (S.ev.olBeat || 0) + 1;
  const tgt = S.carrier || qbOf(S);
  if (tgt) { const [ux, uy] = U.unit(tgt.x - r.x, tgt.y - r.y); r.vx = ux * 3.5 * burst; r.vy = uy * 3.5 * burst; r.burst = 0.5; }
  if (r.isUser) S.ev.shed = true;
}
function updateBlocks(S, dt) {
  for (const e of S.engs.slice()) {
    const { b, r } = e; e.t += dt;
    if (b.down || r.down || r === S.carrier || b === S.carrier) { shed(S, e, 0.3); continue; }
    const tgt = r.isUser ? null : (S.carrier && S.carrier.team !== r.team ? S.carrier : (r.team === 'D' ? qbOf(S) : S.carrier));
    let gx, gy;
    if (r.isUser) {
      const inp = S._inp; const [dx, dy] = inp ? inputDir(S, inp) : [0, 0];
      if (dx || dy) { gx = dx; gy = dy; } else { const q = S.carrier || qbOf(S) || S.ball; if (q) [gx, gy] = U.unit(q.x - r.x, q.y - r.y); else { gx = r.team === 'D' ? -1 : 1; gy = 0; } }   // v37: no carrier and no QB (loose ball / kick) — push upfield instead of crashing
    } else if (tgt) [gx, gy] = U.unit(tgt.x - r.x, tgt.y - r.y); else { gx = r.team === 'D' ? -1 : 1; gy = 0; }
    const run = S.runPhase || S.caught;
    const rs = nr(Math.max(r.R.PMV, r.R.FMV, r.R.BSH)) + (run && hasAb(r, 'shed') ? 0.15 : 0);
    const bs = nr(run ? b.R.RBK : b.R.PBK);
    const powR = (0.45 + 0.55 * r.str) * (0.6 + 0.4 * rs) * (r.stun > 0 ? 0.4 : 1);
    const powB = (0.45 + 0.55 * b.str) * (0.6 + 0.4 * bs) * (b.stun > 0 ? 0.3 : 1) * (S.setup.chem != null && S.user && b.team === S.user.team && S.carrier === S.user ? 1 + (S.setup.chem - 50) * 0.005 : 1); // teammates block harder for a player they believe in
    // pass pro decays the longer the QB holds it: the pocket collapses (2.5s+ is borrowed time)
    const hold = !run && r.team === 'D' && !S.thrown ? Math.max(0, S.t - (S.snapT || 0) - 2.5) : 0;
    // a rusher the offense is game-planning for (record pace) sees slide protection / a chip: he's worked by two men
    const focus = r.isUser && r.team === 'D' && S.setup.focusUser ? S.setup.focusUser : 0;
    const net = powR - powB * (1 + 0.55 * focus) + hold * 0.16;
    // push along goal + slide laterally
    const px = -gy, py = gx;
    const latWant = r.isUser ? 0 : (U.rand() < 0.5 ? 0 : 0);
    r.vx = gx * net * 3.2 + px * latWant; r.vy = gy * net * 3.2 + py * latWant;
    if (e.seal) { const w = U.clamp(0.25 + (powB - powR) * 1.1, 0.06, 0.5); r.vy = U.lerp(r.vy, e.seal * (0.7 + 1.1 * Math.max(0, powB - powR + 0.2)), w); r.vx *= 1 - 0.3 * w; }   // sealed: driven away from the return lane
    if (r.isUser) { const [dx, dy] = S._inp ? inputDir(S, S._inp) : [0, 0]; const lat = dx * px + dy * py; r.vx += px * lat * 1.1 * (0.5 + r.agi); r.vy += py * lat * 1.1 * (0.5 + r.agi); }
    b.vx = r.vx; b.vy = r.vy;
    const sep = b.rad + r.rad + 0.02;
    b.x = U.lerp(b.x, r.x + gx * sep, 0.25); b.y = U.lerp(b.y, r.y + gy * sep, 0.25);
    // AI shed probability (user must use moves, gets a small passive chance)
    let lam = 0.16 * Math.exp(2.8 * (rs - bs)) * (run ? 1.3 : 1);
    if (S.kind === 'kickoff' || S.kind === 'punt') lam *= 5.5;                    // return blocks: set up and squared, they hold a beat
    else if (!['OL', 'TE'].includes(b.role) || Math.abs(r.x - S.los) > 4) lam *= 3.5; // stalk blocks in space don't stick
    if (r.isUser) lam *= r.role === 'DE' ? 0.75 - 0.3 * Math.max(0, diffHs(S)) : 0.3;
    if (b.isUser) { // your block: anchor by holding toward him, punch with Space
      const [ix, iy] = S._inp ? inputDir(S, S._inp) : [0, 0], [tx, ty] = U.unit(r.x - b.x, r.y - b.y), into = ix * tx + iy * ty;
      const anchor = into > 0.3, lose = into < -0.3; b.blkT = (b.blkT || 0) + dt;
      lam *= (anchor ? 0.65 : lose ? 2 : 1.25) * (b.punch > 0 ? 0.25 : 1);
      if (anchor || b.punch > 0) { const push = (run ? 1.6 : 0.8) * dt * (0.5 + nr(run ? b.R.RBK : b.R.PBK)) * (b.punch > 0 ? 2 : 1); r.x += push; b.x += push; }
      if (run && e.x0 != null && r.x - e.x0 > 2.2 && !S.ev.pancake) { S.ev.pancake = true; r.stun = Math.max(r.stun, 1.2); S.msgs.push('PANCAKE!'); sfx(S, 'pop', { x: r.x, v: 1 }); }
    }
    lam *= 1 + hold * 2.2;
    // blocking-interaction fouls: on runs, a blocker whose man is reaching the ball carrier may grab; long pass-pro reps produce hands to the face
    if (S.kind === 'scrimmage' && S.phase === 'live' && !e.fChk) {
      const car = S.carrier;
      if (run && car && car.team === b.team && U.dist(r, car) < 3) { e.fChk = true; const losing = U.clamp(1 + (rs - bs) * 1.5, 0.4, 1.8); if (!maybeFlag(S, 'oh', b, losing, { spot: b.x })) maybeFlag(S, 'dh', r, 0.12, { spot: r.x }); }
      else if (!run && e.t > 1 && b.team === 'O') { e.fChk = true; maybeFlag(S, 'iuhD', r, r.move ? 1.6 : 1, { spot: S.los }) || maybeFlag(S, 'iuhO', b, 1, { spot: b.x }); }
    }
    if (e.t > 0.25 && U.chance(lam * dt)) shed(S, e, 0.8);
    else if (e.t > (hold ? 2.2 : 6)) shed(S, e, 0.5);
  }
}

// --------------------------------------------------------------------
//  Collisions (circle bodies, inelastic impulse)
// --------------------------------------------------------------------
function collide(S) {
  const P = S.P, n = P.length, car = S.carrier;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = P[i], b = P[j];
    if (a.down || b.down) continue;
    if (a.eng && a.eng === b.eng) continue;
    if (car && ((a === car && b.team !== car.team) || (b === car && a.team !== car.team))) continue; // tackle system handles
    if (a.z > 0.5 || b.z > 0.5) continue;
    const mate = car && (a === car || b === car) && a.team === b.team; // carriers squeeze through their own blockers' creases
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = (a.rad + b.rad) * (mate ? 0.45 : 1);
    if (d >= m || d < 1e-5) continue;
    const nx = dx / d, ny = dy / d, ov = m - d;
    const ia = 1 / a.mass, ib = 1 / b.mass, s = ia + ib;
    a.x -= nx * ov * ia / s; a.y -= ny * ov * ia / s; b.x += nx * ov * ib / s; b.y += ny * ov * ib / s;
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn < -3.2 && !mate) sfx(S, 'pop', { x: a.x, v: Math.min(1, -vn / 8) });
    if (S.thrown && S.pass && S.pass.thrower && !S.rtpChk && (a === S.pass.thrower || b === S.pass.thrower) && a.team !== b.team && vn < -5 && S.t - S.pass.t0 > 0.45) { S.rtpChk = true; const hitter = a === S.pass.thrower ? b : a; maybeFlag(S, 'rtp', hitter, U.clamp(-vn / 6, 0.8, 1.8), { spot: S.los }); }
    // chop block: a second blocker arriving low on a defender already engaged on a run
    if (!S.chopChk && S.kind === 'scrimmage' && (S.runPhase || (S.carrier && S.carrier.slot !== 'QB')) && a.team !== b.team && vn < -2) { const blk = a.team === 'O' ? a : b, df = a.team === 'O' ? b : a; if (blk.role === 'OL' && df.eng && df.eng.b !== blk) { S.chopChk = true; maybeFlag(S, 'chop', blk, 1, { spot: blk.x }); } }
    if (a.team !== b.team && vn < -0.8 && S.kind === 'scrimmage') coverContact(S, a, b, -vn);
    if (vn < 0 && !mate) { const J = -(1.05) * vn / s; a.vx -= J * ia * nx; a.vy -= J * ia * ny; b.vx += J * ib * nx; b.vy += J * ib * ny; }
  }
}

// --------------------------------------------------------------------
//  Tackling — momentum + ratings + moves
// --------------------------------------------------------------------
// functional size for contact: mass scaled by strength (a 250-lb back with 90 STR plays bigger than a 250-lb QB with 55)
function pw(q) { return q.mass * (0.55 + 0.9 * nr(q.R.STR)); }
function tackles(S, dt) {
  const c = S.carrier; if (!c || c.down) return;
  if (S.tush && !S.tush.done && c.slot === 'QB') return;
  if (S.wrap) { wrapStep(S, dt); return; }   // v34: a pile is being resolved
  if (S.setup.soloTackle && !c.isUser) { const sp = Math.hypot(c.vx, c.vy), cap = c.maxSpd * 0.68; if (sp > cap) { c.vx *= cap / sp; c.vy *= cap / sp; } }   // v39 tutorial tackle steps: practice tempo, so you can get there
  if (S.grasp) { graspStep(S, dt); return; }   // v38: a passer in the grasp still gets a moment to throw
  // bobble: a ball jarred loose in the carrier's hands — secured after ~0.6 s unless someone gets to it first
  if (c.bob != null) { if (S.t - c.bob > 0.6) { c.bob = null; if (c.isUser) S.msgs.push('SECURED IT'); } else { c.vx *= 0.985; c.vy *= 0.985; } }
  const touching = [];
  for (const d of S.P) {
    if (d.team === c.team || d.down || d.tackleCD > 0) continue;
    if (S.setup.soloTackle && !d.isUser) { if (U.dist(c, d) < c.rad + d.rad + 0.45) { c.vx *= 0.9; c.vy *= 0.9; d.holdUp = c; } continue; }   // v38 tutorial: the others hold him up, the tackle is yours
    const reach = c.rad + d.rad + 0.42 + (d.move === 'dive' ? 0.9 : 0) + (d.move === 'strip' ? 0.2 : 0);
    if (U.dist(c, d) < reach) touching.push(d);
  }
  if (!touching.length) return;
  touching.sort((a, b2) => U.dist(c, a) - U.dist(c, b2));
  const n = touching.length, held = touching.some((d) => d.holdUp === c);
  for (let i = 0; i < n; i++) {
    const d = touching[i], prim = i === 0;
    if (d.fooled > 0) continue;
    if (c.inAir && c.move === 'hurdle' && d.move === 'dive') { d.tackleCD = 0.6; continue; }
    const [nx, ny] = U.unit(c.x - d.x, c.y - d.y);
    const closing = Math.max(0, (d.vx - c.vx) * nx + (d.vy - c.vy) * ny);
    const front = (c.vx * -nx + c.vy * -ny) / (Math.hypot(c.vx, c.vy) + 0.01); // >0: defender in front of the carrier, <0: from behind
    if (S.proc && !S.proc.done && S.proc.p === c && procContact(S, c, d, closing)) return;   // v34: the ball came out before the catch was complete
    // AI tacklers pick a technique too: a big hitter squares up and fires, the second man in goes for the ball
    if (!d.isUser && !d.move && !d.eng) {
      if (closing > 3.5 && front > 0 && U.chance(0.35 * nr(d.R.HPW))) { d.move = 'hit'; d.moveT = 0.3; }
      else if ((n > 1 || held) && !prim && U.chance(0.25 + 0.25 * nr(d.R.HPW))) { d.move = 'strip'; d.moveT = 0.45; }
    }
    // peanut punch: the arm goes at the ball instead of around the man (best from the side/behind while he's held up)
    if (d.move === 'strip' && !d.stripTried) {
      d.stripTried = true; d.punchT = S.t;
      const ang = front < 0.3 ? 1.4 : 0.6, pk = (0.05 + 0.2 * nr(d.R.HPW)) * (1.3 - nr(c.R.CAR)) * ang * (n > 1 || held ? 1.5 : 1) * (c.protect ? 0.2 : 1) * (c.bob != null ? 2.5 : 1) * (S.setup.weather ? S.setup.weather.fum || 1 : 1);
      if (U.chance(pk)) { S.ev.tackler = null; fumble(S, c, d, 'PUNCHED OUT!'); return; }
    }
    const mc = c.mass * Math.hypot(c.vx, c.vy) + 0.3, md = d.mass * Math.max(1, closing) + 0.3;
    const sizeR = pw(c) / pw(d), wear = Math.pow(0.72, c.load || 0);   // every broken tackle this play costs the carrier balance
    let p = 0.64 + 0.32 * nr(d.R.TAK) - 0.2 * nr(c.R.BTK);
    // ball-carrier moves work on the man they're aimed at — not on a pile; a repeated stiff arm loses its pop
    if (c.move === 'stiff' && front > -0.2 && prim) { const k = c.stiffN = (c.stiffN || 0) + 1; p -= 0.3 * nr(c.R.SFA) * (hasAb(c, 'stiff') ? 1.3 : 1) * U.clamp(sizeR, 0.35, 1.3) * Math.pow(0.6, k - 1) * wear; }
    if (c.move === 'truck') p -= 0.34 * nr(c.R.TRK) * U.clamp(Math.sqrt(sizeR) * mc / md, 0.3, 1.6) * (hasAb(c, 'truck') ? 1.3 : 1) * wear * (prim ? 1 : 0.3);
    if (c.move === 'spin' && !c.spinUsed && prim) { c.spinUsed = true; p -= 0.45 * nr(c.R.SPM) * (1.2 - 0.45 * nr(d.R.AGI)) * wear; }
    if (c.move === 'juke' && prim) p -= 0.22 * nr(c.R.JKM) * (1.2 - 0.45 * nr(d.R.AGI)) * wear;
    if (c.inAir) p += 0.15;
    if (c.protect) p += 0.05;
    if (d.eng) p *= 0.5; // arm tackle while blocked
    if (d.move === 'dive') p -= 0.08;
    if (d.move === 'strip') p -= 0.12;   // one arm on the ball is one arm off the man
    if (d.move === 'hit') p += sizeR > 1.3 ? -0.1 * Math.min(1, sizeR - 1.3) : 0.06 + 0.06 * nr(d.R.HPW);   // a much bigger, stronger back can bounce a hit
    p += 0.12 * (U.clamp(md / mc, 0.35, 2.2) - 1) - 0.1 * (U.clamp(sizeR, 0.5, 1.8) - 1);
    if (n > 1) p += 0.22 * (n - 1);
    p += 0.07 * (c.load || 0);
    if (hasAb(c, 'escape') && c.slot === 'QB' && !S.thrown) p -= 0.08;
    if (c.isUser && c.slot === 'QB' && !S.thrown) p -= c.x < S.los ? 0.04 : 0.05; // small arcade allowance; size and strength decide the rest
    if (c.turbo) p -= 0.03;
    if (S.yac && c === S.caught) p += 0.07; // receivers in traffic go down: YAC is earned, not given
    if (c.isUser) p += 0.12 * (1 - c.stamina); // gassed players go down easier
    if ((S.kind === 'kickoff' || S.kind === 'punt') && c.brokeT != null && S.t - c.brokeT < 0.9) p += 0.28; // a returner who just broke one is off balance: the next man cleans it up
    p = U.clamp(p, 0.06, 0.97);
    if (U.chance(p)) {
      let fum = (S.setup.weather ? S.setup.weather.fum : 1) * (c.isUser && S.setup.pulse && S.setup.pulse.vsUser ? 1 + S.setup.pulse.v : 1) * 0.012 * (1.2 - nr(c.R.CAR)) * (d.move === 'hit' ? 3.5 * (0.5 + nr(d.R.HPW)) * (hasAb(d, 'hit') ? 1.5 : 1) : 1) * (c.protect ? 0.2 : 1);
      if (closing > 6) fum *= 1.6;
      if (c.bob != null) fum *= 4;
      if (touching.some((q) => q !== d && q.move === 'strip')) fum *= 2;
      if (c.isUser) fum *= 1 + (1 - c.stamina) * 0.6;
      // what kind of tackle it was: drives the tackler's animation and how the carrier goes down
      const kind = d.move === 'dive' ? 'dive' : d.move === 'hit' ? (closing > 4.5 && sizeR < 1.15 ? 'shoulder' : 'hit') : front < -0.35 ? 'drag' : closing > 6.5 && n === 1 && Math.hypot(c.vx, c.vy) > 5 && !S.P.some((q) => q !== d && q.team === d.team && !q.down && U.dist(q, c) < 4) ? 'open' : d.mass < c.mass * 0.85 && closing < 3.5 ? 'low' : n > 1 ? 'gang' : 'wrap';
      d.tkKind = kind;
      if (S.proc && !S.proc.done && S.proc.p === c && procGround(S, c, d, closing)) return;   // went to the ground in the act of catching and lost it
      // v34 gang tackles: an arm / ankle / drag tackle on a carrier with momentum becomes a pile resolved by force
      // (more tacklers join, the carrier drives, forward progress decides the spot); big hits and dives stop him at once
      if (S.kind === 'scrimmage' && !c.inAir && ['drag', 'low', 'gang', 'arm', 'wrap'].includes(kind) && Math.hypot(c.vx, c.vy) > 2.2 && !(c.slot === 'QB' && !S.thrown && c.x < S.los) && wrapStart(S, c, touching, d, mc, md)) return;
      if (graspOK(S, c, d, closing)) { graspStart(S, c, d, touching); return; }   // v38: the sack isn't over until he's down — he can still try to throw
      S.ev.tackler = d; S.ev.assists = touching.filter((x) => x !== d);
      S.tk = { d, x: c.x, behind: front < -0.35, speed: Math.hypot(c.vx, c.vy), closing, hit: d.move === 'hit', kind, defenseless: !!(S.yac && c === S.caught && S.t - S.yac.t < 0.35) };
      if (U.chance(fum)) { fumble(S, c, d); return; }
      const [vx, vy] = U.unit(c.vx, c.vy);
      if (kind === 'shoulder' && front > 0) { const k = U.clamp(md / mc, 0.4, 1.6) * 0.7; c.x += nx * k; c.y += ny * k * 0.5; }   // stood up and driven back
      else { const share = mc / (mc + md); c.x += vx * 0.9 * share; c.y += vy * 0.4 * share; }   // falls forward with his momentum share
      let cPose = typeof ANIM !== 'undefined' ? ANIM.poseFromHit(c, d, closing) : 'side';
      if (kind === 'shoulder' && front > 0) cPose = 'back'; else if (kind === 'low' || kind === 'drag') cPose = 'stomach';
      c.vx *= 0.2; c.vy *= 0.2; fall(c, c.move === 'dive' ? 'stomach' : cPose, 9, 'tackled');
      fall(d, kind === 'dive' || kind === 'low' || closing > 4 ? 'stomach' : kind === 'shoulder' ? 'knee' : U.chance(0.5) ? 'knee' : 'side', 1.2); d.vx *= 0.3; d.vy *= 0.3;
      if (d.move === 'hit' && closing > 4) S.msgs.push(kind === 'shoulder' ? 'BIG HIT!' : 'HIT STICK!');
      const isSack = c.slot === 'QB' && !S.thrown && c.x < S.los && S.kind === 'scrimmage';
      sfx(S, isSack ? 'sack' : 'tackle', { x: c.x, v: Math.min(1.3, 0.35 + closing / 9 + (d.move === 'hit' ? 0.35 : 0)), us: c.isUser || d.isUser });
      endPlay(S, 'tackle', c.x);
      return;
    } else {
      // broken tackle: defender bounces off, carrier loses momentum and some balance
      const bump = U.clamp(mc / md, 0.4, 2.2);
      d.tackleCD = 0.8; d.stun = 0.6; d.vx = -nx * 2 * bump; d.vy = -ny * 2 * bump;
      if (d.move === 'dive') fall(d, 'stomach', 0.8);
      else if (c.move === 'truck' && sizeR > 1.15 && prim) fall(d, 'back', 1.1);   // run over
      c.vx *= 0.82 - 0.05 * Math.min(2, c.load || 0); c.vy *= 0.82 - 0.05 * Math.min(2, c.load || 0);
      c.load = (c.load || 0) + 1; S.ev.broken++; d.missT = S.t; c.brokeT = S.t;
      // a hit that doesn't bring him down can still jar the ball: bobble (recovered if no one gets a hand on it)
      if ((d.move === 'hit' || closing > 4.5) && c.bob == null && U.chance(0.09 * (1.25 - nr(c.R.CAR)) * (c.protect ? 0.3 : 1))) { c.bob = S.t; S.msgs.push('BOBBLE!'); }
      if (c.isUser) S.msgs.push(c.move === 'truck' && sizeR > 1.15 ? 'TRUCKED HIM!' : c.move === 'stiff' ? 'STIFF ARM!' : 'BROKEN TACKLE');
      sfx(S, 'tackle', { x: c.x, v: 0.45 });
      if (d.isUser) S.ev.missed = (S.ev.missed || 0) + 1;
    }
  }
}

// ---------------------------------------------------------------- v34 catch process
// A catch is complete when the receiver has the ball, his feet (in-bounds rule) and has held it long enough to be a
// runner. Until then a hit can knock it out (incomplete, not a fumble) and going to the ground can jar it loose.
// Ratings decide the odds (CTH, CIT, SPC, STR vs the hitter's HPW and how hard he arrived); every roll is recorded as a
// margin (how close it was) for replay review.
function procStart(S, p, act, contest) {
  S.proc = { p, t: S.t, dur: 0.52 - 0.12 * nr(p.R.CTH), act, contest: contest || 0, dive: p.move === 'dive' || p.inAir || S.ball.z > 2.2, int: act === 'int', done: false, hitBy: [], m: null };
}
function procStep(S) {
  const P = S.proc, c = P.p;
  if (S.carrier !== c) { P.done = true; return; }
  if (c.down && !P.ground) { if (procGround(S, c, null, 0)) return; }   // landed from a dive / was brought down
  if (S.t - P.t > P.dur) P.done = true;   // a runner now: anything after this is a fumble
}
function procLoose(S, c, cause, m) {
  const P = S.proc, b = S.ball; P.done = true; P.lost = true;
  S.procEv = { cause, m, t: S.t, x: c.x, y: c.y, p: c, team: c.team, int: P.int };
  b.st = 'air'; b.holder = null; b.x = c.x; b.y = c.y; b.z = Math.max(0.4, c.z + 0.6); b.vx = c.vx * 0.4 + U.rand(-1.5, 1.5); b.vy = c.vy * 0.4 + U.rand(-1.5, 1.5); b.vz = cause === 'ground' ? 0.8 : 2.2;
  S.carrier = null; S.caught = null; S.yac = null; if (P.int) S.intBy = null;
  sfx(S, 'catch', { v: 1 }); S.msgs.push(P.int ? 'NO INTERCEPTION · BALL CAME OUT' : cause === 'ground' ? 'BALL HIT THE GROUND · INCOMPLETE' : 'JARRED LOOSE · INCOMPLETE');
  endPlay(S, 'inc', S.los); return true;
}
function procContact(S, c, d, closing) {
  const P = S.proc; if (P.hitBy.includes(d)) return false; P.hitBy.push(d);
  const hard = d.move === 'hit' ? 1 : closing > 4.5 ? 0.7 : closing > 2.5 ? 0.4 : 0.15, el = U.clamp((S.t - P.t) / P.dur, 0, 1);
  let pl = 0.015 + 0.17 * hard * (1 - 0.6 * el) + (d.move === 'strip' ? 0.06 : 0) + 0.04 * P.contest + (P.act === 'rac' ? 0.03 : P.act === 'poss' ? -0.025 : 0) + (P.dive ? 0.025 : 0);
  pl *= (1.35 - 0.55 * nr(P.int ? c.R.CTH : c.R.CIT) - 0.25 * nr(c.R.STR)) * (0.75 + 0.5 * nr(d.R.HPW)) * (S.setup.weather && S.setup.weather.fum ? S.setup.weather.fum : 1);
  pl = U.clamp(pl, 0.01, 0.6); const r = Math.random(), m = r - pl;
  P.m = P.m == null ? m : Math.min(P.m, m); P.hard = Math.max(P.hard || 0, hard);
  if (r < pl) return procLoose(S, c, 'hit', m);
  if (hard >= 0.7 && c.isUser) S.msgs.push('HELD ON!');
  return false;
}
function procGround(S, c, d, closing) {
  const P = S.proc; if (P.ground) return false; P.ground = true;
  const hard = d ? (d.move === 'hit' ? 1 : closing > 4 ? 0.6 : 0.3) : 0;
  let pg = 0.02 + (P.dive ? 0.06 : 0.01) + 0.05 * hard - 0.035 * nr(c.R.SPC) - 0.03 * nr(c.R.CTH) + 0.03 * P.contest;
  pg = U.clamp(pg * (S.setup.weather && S.setup.weather.catchPen ? 1 + S.setup.weather.catchPen * 4 : 1), 0.005, 0.35);
  const r = Math.random(), m = r - pg; P.m = P.m == null ? m : Math.min(P.m, m);
  if (r < pg) return procLoose(S, c, 'ground', m);
  return false;
}
// ---------------------------------------------------------------- v34 gang tackles: the pile
// The first wrap doesn't end the run by itself: carrier and tacklers push along the carrier's line, more defenders
// join (each takes his own spot around the man — no stacking), and the balance of force decides: stopped, slowed, driven
// back, dragged down, or (one-on-one, a strong back) broken free. Forward progress sets the spot. Forces use the same
// mass × strength measure as every other contact (pw) and the tush-push pile.
function wrapStart(S, c, touching, d, mc, md) {
  const sp = Math.hypot(c.vx, c.vy), dir = [c.vx / sp, c.vy / sp];
  // a lighter, slower carrier into a sound tackle just goes down; momentum and power make a pile
  const drive = (mc / (md + 0.3)) * (0.6 + 0.6 * nr(c.R.BTK)) * (0.7 + 0.5 * nr(c.R.STR));
  if (drive < 0.75 && touching.length <= 1) return false;
  const W = S.wrap = { c, ds: [], t0: S.t, dir, v: sp * 0.55, mom: Math.min(1.5, sp / 6), stall: 0, best: c.x * dir[0] + c.y * dir[1], bestX: c.x, broke: false };
  for (const q of touching) { wrapJoin(S, q); if (!S.wrap) return true; }   // a strip on the way in ends it as a fumble
  S.ev.tackler = d; S.msgs.push(touching.length > 1 ? 'GANG TACKLE' : 'WRAPPED UP');
  return true;
}
function wrapJoin(S, d) {
  const W = S.wrap; if (!W) return; const c = W.c; if (W.ds.includes(d) || W.ds.length >= 5) return;
  const ang = Math.atan2(d.y - c.y, d.x - c.x), gap = (x, y) => Math.abs(((x - y + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); let a = ang;
  for (const off of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.1]) { a = ang + off; if (!W.ds.some((o) => gap(o.wrapA, a) < 0.75)) break; }   // his own spot on the pile, nearest the side he came from
  d.wrapA = a; d.tackleCD = 9; W.ds.push(d);
  if (W.ds.length > 1 && !W.strip && !d.stripTried && !d.isUser && U.chance(0.2 + 0.25 * nr(d.R.HPW))) {   // the second man in goes for the ball (one try per pile)
    W.strip = true; d.stripTried = true; d.punchT = S.t; const pk = (0.012 + 0.05 * nr(d.R.HPW)) * (1.3 - nr(c.R.CAR)) * (c.protect ? 0.2 : 1) * (S.setup.weather ? S.setup.weather.fum || 1 : 1);
    if (U.chance(pk)) { wrapEnd(S, true); fumble(S, c, d, 'PUNCHED OUT!'); }
  }
}
function wrapStep(S, dt) {
  const W = S.wrap, c = W.c; if (!W || S.carrier !== c || c.down) { S.wrap = null; return; }
  for (const d of S.P) if (d.team !== c.team && !d.down && !d.eng && !W.ds.includes(d) && U.dist(c, d) < c.rad + d.rad + 0.55) { wrapJoin(S, d); if (!S.wrap) return; }
  const f = (q, k) => pw(q) * (0.55 + 0.45 * nr(k));
  const helpers = S.P.filter((q) => q.team === c.team && q !== c && !q.down && U.dist(q, c) < 1.3 && ((q.x - c.x) * W.dir[0] + (q.y - c.y) * W.dir[1]) < -0.1);
  let cF = f(c, c.R.BTK != null ? c.R.BTK : c.R.STR) * (1 + 0.35 * W.mom) + helpers.reduce((s2, q) => s2 + 0.6 * f(q, q.R.STR), 0);
  let dF = 0; for (const d of W.ds) { const into = -(((d.x - c.x) * W.dir[0] + (d.y - c.y) * W.dir[1]) / (U.dist(c, d) || 1)); dF += f(d, d.R.TAK) * (into < -0.3 ? 1 : into < 0.3 ? 0.8 : 0.6); }   // in front stops, from behind drags
  W.mom = Math.max(0, W.mom - dt * 2.4);
  const ratio = (cF - dF) / Math.max(0.1, cF + dF);
  W.v = U.lerp(W.v, U.clamp(ratio * 4 + W.mom * 1.4, -1.6, 3), 0.12);
  const dx = W.dir[0] * W.v * dt, dy = W.dir[1] * W.v * dt;
  c.x += dx; c.y += dy; c.vx = W.dir[0] * W.v; c.vy = W.dir[1] * W.v; c.tushT = S.t;
  for (const d of W.ds) {   // slide round the man to his spot (never through him), at body contact distance
    const r = c.rad + d.rad + 0.05, cur = Math.atan2(d.y - c.y, d.x - c.x), dd = ((d.wrapA - cur + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    const a = cur + U.clamp(dd, -0.18, 0.18), rr = U.lerp(Math.max(r * 0.9, Math.hypot(d.x - c.x, d.y - c.y)), r, 0.4);
    d.x = c.x + Math.cos(a) * rr; d.y = c.y + Math.sin(a) * rr; d.vx = c.vx; d.vy = c.vy; d.pushT = S.t;
  }
  const prog = c.x * W.dir[0] + c.y * W.dir[1]; if (prog > W.best) { W.best = prog; W.bestX = c.x; }
  const el = S.t - W.t0;
  if (W.ds.length === 1 && !W.broke && el > 0.22 && ratio > 0.3) {   // one man hanging on: a strong back can shed him once
    W.broke = true; const d = W.ds[0];
    if (U.chance(0.45 * nr(c.R.BTK != null ? c.R.BTK : c.R.STR) * ratio * Math.pow(0.72, c.load || 0))) {
      S.wrap = null; d.tackleCD = 0.9; d.stun = 0.5; fall(d, 'stomach', 0.9); c.load = (c.load || 0) + 1; S.ev.broken++; c.brokeT = S.t; c.vx = W.dir[0] * Math.max(3, W.v * 1.4); c.vy = W.dir[1] * Math.max(3, W.v * 1.4);
      S.ev.tackler = null; S.msgs.push(c.isUser ? 'BROKE FREE!' : 'Broke the tackle'); sfx(S, 'tackle', { x: c.x, v: 0.5 }); return;
    }
  }
  if (W.v < 0.25) W.stall += dt; else W.stall = Math.max(0, W.stall - dt);
  if (W.stall > 0.3 || el > 1.5 - 0.15 * W.ds.length || (W.v < -0.6 && el > 0.45)) wrapEnd(S, false);
}
function wrapEnd(S, loose) {
  const W = S.wrap; if (!W) return; S.wrap = null; const c = W.c;
  for (const d of W.ds) { d.tackleCD = 0.6; fall(d, U.chance(0.5) ? 'knee' : 'stomach', 1.2); }
  if (loose) return;
  S.ev.tackler = W.ds[0] || S.ev.tackler; S.ev.assists = W.ds.slice(1);
  S.tk = { d: W.ds[0], x: c.x, behind: false, speed: Math.abs(W.v), closing: 2, hit: false, kind: 'gang', pile: W.ds.length };
  fall(c, W.v < -0.3 ? 'back' : 'stomach', 9, 'tackled'); c.vx *= 0.2; c.vy *= 0.2;
  const isSack = c.slot === 'QB' && !S.thrown && c.x < S.los && S.kind === 'scrimmage';
  sfx(S, isSack ? 'sack' : 'tackle', { x: c.x, v: 0.8, us: c.isUser });
  if (W.ds.length > 1) S.msgs.push(W.v < -0.3 ? 'DRIVEN BACK' : 'GANG TACKLE');
  endPlay(S, 'tackle', W.bestX);   // forward progress
}

// ---------------------------------------------------------------------------------------------------- v38: in the grasp
// A passer who is caught behind the line (not a blindside shot) is held for a moment before he goes down. In that window
// he can still throw — you by releasing a receiver, the CPU by its read — but a ball thrown in the grasp is a gamble:
// the arm is hit (more error and wobble, less velocity, so more incompletions, ducks and picks) and the ball can be
// knocked loose before the arm comes forward (a fumble). Nothing thrown: it's a sack when the window closes.
function graspOK(S, c, d, closing) {
  if (S.grasp || S.graspDone || S.kind !== 'scrimmage' || c.slot !== 'QB' || S.thrown || c.x >= S.los + 0.2 || !S.play) return false;
  if (!(S.play.type === 'pass' || (S.tr && S.tr.passer === c))) return false;
  if (d.move === 'hit' && closing > 4) return false;   // a full-speed hit stick: down at once (it can still jar the ball out)
  return true;
}
function graspStart(S, c, d, touching) {
  const str = nr(c.R.STR != null ? c.R.STR : 60), dur = (0.3 + 0.22 * str + (hasAb(c, 'escape') ? 0.08 : 0)) / Math.max(1, touching.length * 0.75);
  S.grasp = { c, d, t0: S.t, dur, n: touching.length, px: c.x, py: c.y }; d.tackleCD = 9; d.vx = c.vx; d.vy = c.vy; c.vx *= 0.25; c.vy *= 0.25;
  S.msgs.push(c.isUser ? 'IN THE GRASP — GET IT OUT!' : 'IN THE GRASP'); sfx(S, 'tackle', { x: c.x, v: 0.35 });
}
function graspStep(S, dt) {
  const G = S.grasp, c = G.c, d = G.d;
  if (S.thrown || S.carrier !== c || c.down || d.down) {   // got it off (or the ball came out): he takes the hit after the release
    S.grasp = null; S.graspDone = true; d.tackleCD = 0.5;
    if (S.thrown && !c.down) { fall(c, 'back', 1.1); fall(d, 'stomach', 1.0); }
    return;
  }
  c.x = U.lerp(c.x, G.px, 0.6); c.y = U.lerp(c.y, G.py, 0.6); c.vx *= 0.3; c.vy *= 0.3;   // held: he can't run out of it
  const a = Math.atan2(d.y - c.y, d.x - c.x), r = c.rad + d.rad; d.x = c.x + Math.cos(a) * r; d.y = c.y + Math.sin(a) * r; d.vx = c.vx; d.vy = c.vy; d.pushT = S.t;
  for (const q of S.P) if (q.team !== c.team && q !== d && !q.down && !q.eng && U.dist(q, c) < c.rad + q.rad + 0.4) { G.dur = Math.min(G.dur, S.t - G.t0 + 0.06); break; }   // a second man arriving ends it
  if (S.t - G.t0 < G.dur) return;
  // nothing thrown: sack
  S.grasp = null; S.graspDone = true;
  S.ev.tackler = d; S.ev.assists = S.P.filter((q) => q.team !== c.team && q !== d && !q.down && U.dist(q, c) < 1.6);
  S.tk = { d, x: c.x, behind: false, speed: Math.hypot(c.vx, c.vy), closing: 2, hit: false, kind: 'wrap' };
  const fum = 0.02 * (1.25 - nr(c.R.CAR != null ? c.R.CAR : 60)) * (S.setup.weather ? S.setup.weather.fum || 1 : 1);
  if (U.chance(fum)) { fumble(S, c, d, 'STRIP SACK!'); return; }
  fall(c, 'back', 9, 'tackled'); fall(d, 'stomach', 1.2); c.vx = c.vy = 0;
  sfx(S, 'sack', { x: c.x, v: 0.9, us: c.isUser || d.isUser });
  endPlay(S, 'tackle', c.x);
}
// a throw made in the grasp: returns 'fumble' when the ball is knocked loose before the arm comes forward, else the
// extra error (degrees) and the velocity factor for throwPass
function graspThrow(S, qb) {
  const G = S.grasp; if (!G || G.c !== qb) return null;
  const k = U.clamp((S.t - G.t0) / Math.max(0.05, G.dur), 0, 1), str = nr(qb.R.STR != null ? qb.R.STR : 60), tup = nr(qb.R.TUP != null ? qb.R.TUP : 60);
  const pf = (0.07 + 0.16 * k) * (1.3 - 0.5 * str) * (G.n > 1 ? 1.5 : 1) * (S.setup.weather ? S.setup.weather.fum || 1 : 1);
  S.ev.graspThrow = true;
  if (U.chance(pf)) { S.grasp = null; S.graspDone = true; fumble(S, qb, G.d, 'BALL KNOCKED LOOSE!'); return 'fumble'; }
  S.msgs.push(k < 0.4 ? 'GETS IT OFF!' : 'FLINGS IT AS HE GOES DOWN');
  return { err: 4 + 9 * k * (1.25 - 0.5 * tup), vel: 0.72 + 0.18 * str - 0.12 * k };
}

function fumble(S, c, d, msg) {
  sfx(S, 'tackle', { x: c.x, v: 1.1 }); sfx(S, 'roar', { v: 0.9 });
  S.msgs.push(msg || 'FUMBLE!'); c.fumT = S.t; c.bob = null; S.ev.fumbleBy = c; S.ev.forcedBy = d; S.fumEv = { t: S.t, x: c.x, y: c.y, p: c, team: c.team };
  const b = S.ball; b.st = 'loose'; b.holder = null; S.carrier = null;
  const [ux, uy] = U.unit(c.vx || 1, c.vy);
  b.x = c.x; b.y = c.y; b.z = 1; b.vx = ux * 3 + U.rand(-3, 3); b.vy = uy * 3 + U.rand(-3, 3); b.vz = U.rand(1, 3);
  fall(c, 'side', 1.2); if (!msg) fall(d, 'knee', 1);
  S.fumbleTeam = c.team;
}

// --------------------------------------------------------------------
//  Passing
// --------------------------------------------------------------------
function simulateFlight(x, y, z, vx, vy, vz, zt, wind, maxT = 6) {
  const dt = 1 / 60; let t = 0;
  while (t < maxT) {
    const rx = vx - wind.x * 0.3, ry = vy - wind.y * 0.3, rz = vz;
    const sp = Math.hypot(rx, ry, rz), k = PHY.DRAG * sp;
    vx -= k * rx * dt; vy -= k * ry * dt; vz -= (PHY.G + k * rz) * dt;
    x += vx * dt; y += vy * dt; z += vz * dt; t += dt;
    if (vz < 0 && z <= zt) return { x, y, t };
  }
  return { x, y, t };
}
// how good pass defense is against the user's throws (difficulty, plus the defense keying on a play you keep calling)
function passD(S) { return ((S.diff && S.diff.pd) || 1) * (1 + 0.6 * (S.setup.keyed || 0)); }
// v51: the user's pass meter — fills over T seconds; the green zone is the accurate release
const QB_METER = { T: 0.9, lo: 0.6, hi: 0.84, perfect: 0.045, mid: 0.72 };
// v52: the green zone narrows under pressure — a loud stadium (the full pulse on the road, part of it at home, where the
// moment still weighs on you) and bad weather (rain, snow, fog, a stiff wind). Clear, quiet practice reps keep the full zone.
function meterZone(S) {
  const M = QB_METER, PU = S && S.setup && S.setup.pulse, W = S && S.setup && S.setup.weather;
  const press = PU ? U.clamp(PU.v || 0, 0, 1) * (PU.vsUser ? 1 : 0.4) : 0;
  const wt = W && W.type, mph = S && S.wind ? Math.hypot(S.wind.x || 0, S.wind.y || 0) / 0.4889 : 0;
  const wx = (wt === 'rain' ? 0.22 : wt === 'snow' ? 0.27 : wt === 'fog' ? 0.08 : 0) + U.clamp((mph - 12) * 0.01, 0, 0.14);
  const k = U.clamp(1 - 0.42 * press - wx, 0.45, 1), half = (M.hi - M.lo) / 2 * k;
  return { T: M.T, mid: M.mid, lo: M.mid - half, hi: M.mid + half, perfect: Math.max(0.02, M.perfect * k), k, press, wx };
}
function meterGrade(m, Z) {
  const M = Z || QB_METER;
  if (Math.abs(m - M.mid) <= M.perfect) return { k: 'perfect', miss: 0, label: 'PERFECT RELEASE' };
  if (m >= M.lo && m <= M.hi) return { k: 'good', miss: 0, label: 'ON TARGET' };
  return m < M.lo ? { k: 'early', miss: M.lo - m, label: 'EARLY — OFF TARGET' } : { k: 'late', miss: m - M.hi, label: 'LATE — SPRAYED' };
}
function throwPass(S, qb, tgt, power, lead, opt) {
  // v51: a metered (user) throw picks its own arc from the distance: firm on short throws, more air downfield — a normal spiral
  const meter = opt && opt.meter != null ? meterGrade(opt.meter, opt.zone) : null;
  if (meter) { const D0 = Math.hypot(tgt.x - qb.x, tgt.y - qb.y); power = U.clamp(0.82 - (D0 - 8) * 0.012, 0.5, 0.82); }
  const GT = graspThrow(S, qb); if (GT === 'fumble') return;   // v38
  const R = qb.R, vmax = 15.6 + 11.4 * nr(R.THP) + 1.0 * nr(R.STR || 60);
  const z0 = 2.0, zt = PHY.CATCH_Z;
  let aim = { x: tgt.x, y: tgt.y }, T = 0.6, sol = null;
  // iterate: predict receiver position, account for drag via a shooting correction
  const lob = 1 - power; // tap = touch, hold = bullet
  // Solve for a ball that lands where the receiver WILL be, in stride: predict his spot at the real flight time
  // (drag + arm-strength limit included), aim there, re-predict with the actual flight time, repeat.
  let corr = { x: 0, y: 0 };
  for (let it = 0; it < 6; it++) {
    const pr = predictRoute(tgt, T);
    // v32: the catch point is kept where a receiver can legally make the catch (his body stays ~0.8 yd inside the
    // line, his hands reach ~0.85 yd): a ball led out of bounds is one only an illegal catch could complete
    const want = { x: Math.min(pr.x + lead[0], EZ_BACK), y: U.clamp(pr.y + lead[1], -PHY.HALFW + 1.1, PHY.HALFW - 1.1) };
    aim = { x: want.x + corr.x, y: want.y + corr.y };
    const D = Math.hypot(aim.x - qb.x, aim.y - qb.y);
    const vh = Math.min(vmax * 0.95, (11 + 13 * power) + D * 0.12 * power);
    let Tf = Math.max(0.25, D / vh) * (1 + lob * 0.35), vx, vy, vz;
    // arm strength: loft it more until it's within his arm — but never past the lowest-speed arc (a weak arm on a long
    // throw takes the min-speed trajectory instead of a moonball that comes down on his own head)
    let best = null;
    for (let k = 0; k < 40; k++) { vx = (aim.x - qb.x) / Tf; vy = (aim.y - qb.y) / Tf; vz = (zt - z0 + 0.5 * PHY.G * Tf * Tf) / Tf; const sp = Math.hypot(vx, vy, vz); if (!best || sp < best.sp) best = { sp, vx, vy, vz }; if (sp <= vmax) break; if (best.sp < sp) { ({ vx, vy, vz } = best); break; } Tf *= 1.04; } // arm strength: loft it more and let it hang
    sol = { vx, vy, vz };
    const land = simulateFlight(qb.x, qb.y, z0, vx, vy, vz, zt, S.wind);
    corr = { x: corr.x + (want.x - land.x) * 0.9, y: corr.y + (want.y - land.y) * 0.9 }; // drag correction
    T = land.t;
  }
  let { vx, vy, vz } = sol;
  const sp = Math.hypot(vx, vy, vz); if (sp > vmax) { vx *= vmax / sp; vy *= vmax / sp; vz *= vmax / sp; }
  // accuracy
  const D = Math.hypot(aim.x - qb.x, aim.y - qb.y);
  const accR = D < 13 ? R.SAC : D < 28 ? R.MAC : R.DAC;
  const press = nearestOpp(S, qb).d;
  const run = Math.hypot(qb.vx, qb.vy) / qb.maxSpd;
  let err = 0.4 + 3.4 * (1 - nr(accR));
  if (press < 2.2) err += 2.6 * (1 - nr(R.TUP)) * (2.2 - press);
  err += run * (hasAb(qb, 'onrun') ? 1 : 3);
  if (hasAb(qb, 'acc')) err *= 0.75;
  if (S.setup.weather) err += S.setup.weather.err;
  if (qb.isUser) err *= 1 + (1 - qb.stamina) * 0.4;
  const PU = S.setup.pulse; // stadium pulse rattles the road QB
  if (PU && PU.v > 0.2) { const comp = 1 - 0.35 * nr(qb.R.AWR); if (qb.isUser && PU.vsUser) err *= 1 + (PU.v - 0.2) * 1.3 * comp; else if (!qb.isUser && !PU.vsUser && qb.team !== S.user?.team) err *= 1 + (PU.v - 0.2) * 0.9; }
  if (power > 0.9 && !meter) err += 0.5;
  if (GT) err += GT.err;
  if (S.setup.gameday) err *= qb.isUser ? 1.15 : 1.08; // big-stage nerves
  if (qb.isUser) { // difficulty + scouting: deep balls are the hardest throws in football
    const pd = passD(S), deep = D >= 28 ? 1 : D >= 18 ? 0.45 : 0;
    err = err * (1 + 0.25 * (pd - 1)) + deep * (0.45 + 0.9 * (pd - 1)) + (S.setup.keyed || 0) * 1.2 * deep;
  }
  const wob = U.clamp((err - 1.4) / 5, 0, 1);   // the spin comes from the QB, not the meter: a mistimed release still spirals
  let spdBias = 0;
  if (meter) {
    if (meter.k === 'perfect') err *= 0.72;
    else if (meter.miss > 0) { err += 2.5 + meter.miss * 38; spdBias = meter.k === 'early' ? -(0.04 + meter.miss * 0.6) : 0.04 + meter.miss * 0.5; }
  }
  const yaw = U.gauss() * err * Math.PI / 180, spdErr = 1 + U.gauss() * err * 0.006;
  if (GT) { vx *= GT.vel; vy *= GT.vel; vz *= 0.85 + 0.15 * GT.vel; }   // a hit arm: the ball comes out short and fluttering
  const c = Math.cos(yaw), s = Math.sin(yaw);
  [vx, vy] = [vx * c - vy * s, vx * s + vy * c]; vx *= spdErr * (1 + spdBias); vy *= spdErr * (1 + spdBias); vz *= spdErr;   // v51: a mistimed release sails short / long on the same arc
  const b = S.ball; b.wobble = wob; b.st = 'air'; b.holder = null; b.x = qb.x + qb.face[0] * 0.3; b.y = qb.y + qb.face[1] * 0.3; b.z = z0; b.vx = vx; b.vy = vy; b.vz = vz;
  const land = simulateFlight(b.x, b.y, z0, vx, vy, vz, zt, S.wind);
  S.pass = { target: tgt, t0: S.t, T: land.t, land, thrower: qb, tried: new Set(), prev: {}, startX: S.los };
  if (S.kind === 'scrimmage') {
    // snapshot at the release: linemen depth (ineligible downfield) and coverage contact (holding / illegal contact)
    const cov = [];
    for (const r of S.P) if (r.team === 'O' && (r.role === 'WR' || r.role === 'TE' || r.role === 'RB') && r !== qb) { let best = null, bd = 9; for (const d of S.P) if (d.team === 'D' && !d.down && (d.role === 'CB' || d.role === 'S' || d.role === 'LB')) { const dd = U.dist(d, r); if (dd < bd) { bd = dd; best = d; } } if (best) cov.push({ d: best, sep: bd, depth: r.x - S.los }); }
    S.atThrow = { away: false, land: land.x, ol: S.P.filter((p) => p.team === 'O' && p.role === 'OL').map((p) => ({ num: p.num, dx: p.x - S.los })), cov };
    if (S.thrown) flag(S, 'ifp', qb, { spot: qb.x }); // a second forward pass
    else if (qb.x > S.los + 0.35) maybeFlag(S, 'ifp', qb, 1, { spot: qb.x }); // passer beyond the line of scrimmage
  }
  sfx(S, 'throw', { v: Math.min(1, Math.hypot(vx, vy) / 25) });
  S.thrown = true; S.carrier = null; qb.vx *= 0.5; qb.vy *= 0.5;
}
// where will a receiver be in T seconds if he keeps running his route?
function predictRoute(r, T) {
  if (r.isUser) { // a human receiver goes where he's steering, not where the route card says
    const x = r.x + r.vx * T * 0.95, y = r.y + r.vy * T * 0.95;
    return { x: Math.min(x, EZ_BACK), y: U.clamp(y, -PHY.HALFW + 1, PHY.HALFW - 1) };
  }
  if (!r.route) return { x: r.x + r.vx * T, y: r.y + r.vy * T };
  const pts = r.route.pts; let x = r.x, y = r.y, left = T, i = r.ri;
  const spd = Math.max(Math.hypot(r.vx, r.vy), r.maxSpd * 0.85);
  while (left > 0 && i < pts.length) {
    const d = Math.hypot(pts[i][0] - x, pts[i][1] - y), t = d / spd;
    if (t >= left) { x += (pts[i][0] - x) * left / t; y += (pts[i][1] - y) * left / t; left = 0; break; }
    x = pts[i][0]; y = pts[i][1]; left -= t; i++;
  }
  if (left > 0 && !r.route.stop && pts.length) { const a = pts[pts.length - 1], z = pts.length > 1 ? pts[pts.length - 2] : [r.startX, r.startY]; const [ux, uy] = U.unit(a[0] - z[0], a[1] - z[1]); x += ux * spd * left; y += uy * spd * left; }
  if (x > EZ_BACK) x = r.ezSpot && r.x > 99 ? r.ezSpot.x : EZ_BACK;
  return { x, y: U.clamp(y, -PHY.HALFW + 1, PHY.HALFW - 1) };
}
// ---------------- laterals (backward passes) ----------------
function markTrailers(S, p, dir) {
  if (((S._trT = (S._trT || 0) + 1) % 8) !== 0) return;
  for (const m of S.P) m.trailer = m.team === p.team && m !== p && !m.down && !['OL', 'DL'].includes(m.role) && (m.x - p.x) * dir < -0.8 && (m.x - p.x) * dir > -8 && Math.abs(m.y - p.y) < 7;
}
function trailerFor(S, c) {
  const dir = c.team === 'O' ? 1 : -1; let best = null, bs = -1e9;
  for (const p of S.P) {
    if (p.team !== c.team || p === c || p.down || p.role === 'OL' || p.role === 'DL' || (p.eng && !p.isUser)) continue;
    const back = (p.x - c.x) * dir, d = U.dist(p, c);
    if (back > 0.25 || d < 1.1 || d > 10) continue;
    let sc = -d * 0.6 + (p.isUser ? 2 : 0) + (p.trailer ? 1 : 0);
    for (const o of S.P) if (o.team !== p.team && !o.down) sc -= 2.5 / (0.5 + U.dist(o, p));
    if (sc > bs) { bs = sc; best = p; }
  }
  return best;
}
// a handoff can go wrong: two players' ball security, the weather and a defender in the backfield at the mesh
function exchangeFails(S, giver, taker) {
  if (S.setup.practice) return false;
  const opp = nearestOpp(S, taker), wx = S.setup.weather ? S.setup.weather.fum || 1 : 1;
  const pf = 0.0045 * wx * (1.35 - nr(giver.R.CAR)) * (1.35 - nr(taker.R.CAR)) * (opp && opp.d < 1.6 ? 3 : 1);
  if (!U.chance(pf)) return false;
  const b = S.ball; b.st = 'loose'; b.holder = null; S.carrier = null; b.x = (giver.x + taker.x) / 2; b.y = (giver.y + taker.y) / 2; b.z = 0.9; b.vx = U.rand(-1.5, 1.5); b.vy = U.rand(-1.5, 1.5); b.vz = 0.8;
  S.fumbleTeam = giver.team; S.ev.fumbleBy = taker; taker.bobbleT = S.t; S.msgs.push('FUMBLED EXCHANGE!'); sfx(S, 'roar', { v: 0.8 });
  return true;
}
// =====================================================================================================================
//  v30 · 1v1 special plays: onside kicks, trick-play scripts, tush push, victory formation
// =====================================================================================================================
// ONSIDE: the kicking team bunches to the called side, the receiving hands team moves up; the ball is a live loose ball
// from the tee. The kicking team may only recover once it has gone 10 yards or a receiver has touched it.
function onsideAlign(S) {
  const L = S.los, dir = S.setup.onside.dir || 0;
  const lanes = dir === 0 ? [-14, -10, -6, -3, -1, 1, 3, 6, 10, 14] : [-12, -7, -3, 1, 4, 7, 10, 13, 16, 19].map((y) => y * dir);
  for (let i = 0; i < 10; i++) { const p = S_get(S, 'KC' + i, 'O'); if (p) { p.y = p.startY = U.clamp(lanes[i], -PHY.HALFW + 1, PHY.HALFW - 1); p.x = p.startX = L - 1; } }
  const K = S_get(S, 'K', 'O'); if (K) { K.x = K.startX = L - 5.5; K.y = K.startY = dir * 1.5; }
  [-15, -6, 6, 15].forEach((y, i) => { const p = S_get(S, 'FL' + i, 'D'); if (p) { p.x = p.startX = L + 10.6; p.y = p.startY = y; p.role = 'TE'; } });
  [-18, -9, 0, 9, 18].forEach((y, i) => { const p = S_get(S, 'BL' + i, 'D'); if (p) { p.x = p.startX = L + 15.5; p.y = p.startY = y; } });
  const kr = S_get(S, 'KR', 'D'), k2 = S_get(S, 'KR2', 'D'); if (kr) { kr.x = kr.startX = L + 24; kr.y = kr.startY = 0; } if (k2) { k2.x = k2.startX = L + 20; k2.y = k2.startY = dir ? dir * 10 : 8; }
  S.onside = { dir, L, far: false, touchR: false, kicked: false };
}
function onsideLaunch(S, K) {
  const k = S.kick, b = S.ball, O = S.onside, dir = O.dir;
  if (!K.isUser) { k.power = U.clamp(0.5 + U.gauss() * 0.08, 0.3, 0.75); k.acc = U.clamp(U.gauss() * (0.1 + 0.3 * (1 - nr(K.R.KAC))), -1, 1); }
  // side onside: driven into the turf so it takes a big first hop then skips toward the sideline; middle: the high pop-up
  const pw = k.power, pop = dir === 0;
  const v = pop ? 10.5 + 3 * pw : 11 + 10 * pw, el = (pop ? 52 : 12 + U.gauss() * 3) * Math.PI / 180;
  const yaw = dir * 0.5 + k.aim + k.acc * (0.12 + 0.12 * (1 - nr(K.R.KAC)));
  b.st = 'loose'; b.holder = null; b.x = S.los; b.y = 0; b.z = 0.25; S.fumbleTeam = 'O';
  b.vx = v * Math.cos(el) * Math.cos(yaw); b.vy = v * Math.cos(el) * Math.sin(yaw); b.vz = pop ? v * Math.sin(el) : -5.5 - 2 * pw; b.vz0 = b.vz;   // side kick: top of the ball, driven into the turf -> the big first hop
  k.launched = S.t; k.v = v; O.kicked = true; O.t0 = S.t; sfx(S, 'kick', { v: 0.5 }); S.msgs.push(pop ? 'ONSIDE · POP KICK!' : 'ONSIDE KICK!');
  K.vx *= 0.4; K.vy *= 0.4; k.stage = 4;
  // the kicking side's controller takes the cover man closest to where the ball is going
  if (K.isUser && S.setup.mp) { const ax = S.los + 10, ay = dir * 9; let best = null, bd = 1e9; for (const q of S.P) if (q.team === 'O' && q !== K) { const d = Math.hypot(q.x - ax, q.y - ay); if (d < bd) { bd = d; best = q; } }
    if (best) { best.isUser = true; best.ctl = K.ctl; best.camDir = K.camDir; K.isUser = false; if (S.user === K) S.user = best; else if (S.user2 === K) S.user2 = best; } }
  for (const p of S.P) if (p.team === 'D') p.reactAt = 0.15 + 0.35 * (1 - nr(p.R.PRC || p.R.AWR));
}
function onsideTrack(S) { const O = S.onside, b = S.ball; if (O.kicked && b.x >= O.L + 10) O.far = true; }
// can this player legally take possession? receivers always; the kicking team only after 10 yards or a receiver's touch
function onsideOK(S, p) { const O = S.onside; return p.team === 'D' || O.far || O.touchR; }
// first touch / a clean catch of the pop-up / a muff that keeps it alive
function onsideTouch(S) {
  const b = S.ball, O = S.onside;
  for (const p of S.P) {
    if (p.down) continue; const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (b.z > 0.8 && b.z < 2.4 && d < 0.9 && onsideOK(S, p) && S.t - O.t0 > 0.35) {   // fielding it in the air
      if (U.chance(0.08 * (0.6 + 0.8 * nr(p.R.CTH)))) { b.st = 'held'; b.holder = p; S.recovered = p; S.carrier = null; S.msgs.push(p.team === 'O' ? 'KICKING TEAM CATCHES IT!' : 'CAUGHT BY THE HANDS TEAM'); endPlay(S, 'fumble', p.x); return true; }
    }
    if (p.team === 'D' && !O.touchR && d < p.rad + 0.3 && b.z < 1.6 && U.chance(0.25)) {   // got a hand on it without securing it: it's live for both teams now
      O.touchR = true; b.vx = b.vx * -0.3 + U.rand(-2, 2); b.vy += U.rand(-2.5, 2.5); b.vz = Math.abs(b.vz) * 0.5 + 1; S.msgs.push('MUFFED!');
    }
  }
  return false;
}
// TRICK PLAYS: a play's `seq` is run step by step: give (handoff), pitch / lat (backward toss that flies and must be
// caught), pass (forward pass by whoever holds it), fake, wait, catchLat (lateral after a catch), run (script ends).
function trMeet(a, b) { return { x: (a.x + b.x) / 2 + (a.vx + b.vx) * 0.12, y: (a.y + b.y) / 2 + (a.vy + b.vy) * 0.12 }; }
function trCur(S) { return S.tr && !S.tr.done ? S.play.seq[S.tr.i] : null; }
function trNext(S) { const T = S.tr; T.i++; T.t0 = S.t; T.pending = null; T.passer = null; if (T.i >= S.play.seq.length) T.done = true; else { const st = S.play.seq[T.i]; if (st.run) { T.done = true; S.runPhase = true; } } }
// the user drives the ball only at the "pass" step (and once the script is over)
function trUserTurn(S, p) { const st = trCur(S); return !st || (st.pass && S.ball.holder === p) || S.ball.holder !== p; }
function trickStep(S) {
  const T = S.tr, st = trCur(S), b = S.ball; if (!st) return;
  if (b.st === 'loose' || S.intBy || (S.thrown && !st.catchLat)) { T.done = true; return; }
  const h = b.st === 'held' ? b.holder : null, age = S.t - T.t0, tgtSlot = st.give || st.pitch || st.lat || st.fake || st.catchLat, tgt = tgtSlot && S_get(S, tgtSlot, 'O');
  if (T.pending) { if (b.st === 'held' && b.holder === T.pending) { S.carrier = T.pending; S.handT = S.handT || S.t; trNext(S); const nx = trCur(S); if (nx && (nx.pass || nx.give || nx.lat || nx.pitch)) S.runPhase = false; } return; }   // waiting for a pitch to be caught
  if (!h || h.team !== 'O' || h.down) return;
  if (st.wait != null) { if (st.pump && !h.pumpT) { h.pumpT = S.t; S.msgs.push('PUMP FAKE'); } if (st.statue) h.statueT = h.statueT || S.t; if (age >= st.wait) trNext(S); return; }
  if (st.give && tgt) {
    if (U.dist(h, tgt) < 1.45 && age > (st.min || 0)) {
      if (exchangeFails(S, h, tgt)) { T.done = true; return; }
      b.holder = tgt; S.carrier = tgt; S.handT = S.t; tgt.meshDone = true; h.gaveT = S.t; S.msgs.push(st.call || 'HANDOFF'); trNext(S);
      if (st.after) { const q = S_get(S, st.after, 'O'); }
    } else if (age > 3.2) T.done = true;   // busted: the holder just runs
    return;
  }
  if (st.fake && tgt) { if (U.dist(h, tgt) < 1.3 || age > 1.2) { tgt.fakeT = S.t; S.msgs.push('FAKE!'); for (const d of S.P) if (d.team === 'D' && (d.role === 'LB' || d.role === 'S') && !U.chance(0.25 + 0.5 * nr(d.R.PRC || d.R.AWR))) { d.reactAt = Math.max(d.reactAt || 0, S.t - S.snapT + 0.55); d.fooled = 0.45; } trNext(S); } return; }
  if ((st.pitch || st.lat || st.catchLat) && tgt) {
    if (st.catchLat && S.caught !== h) return;   // hook-and-lateral: wait for the catch
    const dir = 1, behind = (h.x - tgt.x) * dir, d = U.dist(h, tgt);
    if (age > (st.min || 0) && behind > 0.3 && d > 2 && d < 8 && !tgt.down) { lateral(S, h, tgt, { toss: !!st.pitch }); S.msgs.push(st.call || (st.pitch ? 'PITCH' : 'LATERAL!')); T.pending = tgt; }
    else if (age > 3.5) T.done = true;
    return;
  }
  if (st.pass) {
    T.passer = h; T.read = st.pass;
    if (!h.isUser && age > (st.after || 0.6)) {
      if (h.x > S.los + 0.1) { T.done = true; return; }   // across the line: can't throw it, run
      let best = null, bo = -1e9; for (const sl of st.pass) { const r = S_get(S, sl, 'O'); if (!r || r.down) continue; const o = openness(S, h, r) + (sl === st.pass[0] ? 3 : 0); if (o > bo) { bo = o; best = r; } }   // the designed target first
      if (best) { throwPass(S, h, best, 0.7, [0, 0]); trNext(S); }
    } else if (h.isUser && age < 0.05) S.msgs.push('THROW IT: ' + st.pass.map((s, i) => (i + 1) + '→' + s).join('  '));
    return;
  }
}
// movement during the script: the ball holder works toward the next exchange, the next man in the chain runs his path
function aiTrick(S, p, dt) {
  const T = S.tr; if (!T) return null; const st = trCur(S), b = S.ball, h = b.st === 'held' ? b.holder : null;
  if (!st) { if (p === h && p.route && p.route.path && !S.runPhase && S.play.type === 'pass') return null; return null; }
  const tgt = S_get(S, st.give || st.pitch || st.lat || st.fake || st.catchLat || '', 'O');
  if (p === h) {
    if (st.give && tgt) { const d = U.dist(p, tgt); if (d < 3.5) { const m = trMeet(p, tgt); return [...toward(p, m.x, m.y, 0.15), d > 1.6]; }   // meet where the two paths cross
      if (p.route && p.route.path && p.ri < p.route.pts.length) return runRoute(S, p);   // sell it: keep running your path, the next man is coming
      if (p.slot === 'QB' && !p.gaveT && S.handT == null) return [...toward(p, U.lerp(p.x, tgt.x, 0.25), U.lerp(p.y, tgt.y, 0.25), 0.4), false];   // the QB opens to the man coming for it
      return [...toward(p, U.lerp(p.x, tgt.x, 0.3), U.lerp(p.y, tgt.y, 0.3), 0.5), false]; }
    if (st.fake && tgt) return [...toward(p, tgt.x - 0.2, tgt.y, 0.15), false];
    if (st.statue || st.pump) return [0, 0, false];
    if (st.pass) return p.isUser ? null : [...toward(p, p.x - 0.2, p.y, 0.3), false];
    if (st.catchLat) return null;   // the receiver runs with it until the trailer is in position
    if (p.route && p.ri < p.route.pts.length) return runRoute(S, p);
    if ((st.pitch || st.lat) && p.route && p.route.path) return [...toward(p, p.x + 0.15, p.y, 0.5), false];   // end of his path: plant and look for the trailer
    return [...toward(p, p.x + 0.6, p.y, 0.2), false];
  }
  if (p === tgt && p.eng) { const e = p.eng; e.b.eng = null; e.r.eng = null; S.engs = S.engs.filter((x) => x !== e); }
  if (p === tgt && st.give && h && U.dist(p, h) < 3.5) { const m = trMeet(h, p); return [...toward(p, m.x, m.y, 0.15), U.dist(p, h) > 1.6]; }
  if (p.route && p.route.path && !(p === h)) { const pt = p.route.pts[p.ri]; if (pt && pt[2] != null && S.t - S.snapT < pt[2]) return [...toward(p, pt[0], pt[1], 0.3), false];   // timed waypoint: get there and wait
    if (p.ri < p.route.pts.length) return runRoute(S, p); return [0, 0, false]; }
  return null;
}
// TUSH PUSH: the pile moves as one. Offense = line in the box + the pushers on the QB's back + the QB's own drive;
// defense = everybody in the box in front of him. Forward progress is the furthest point the QB reached.
function tushMove(S, p) {
  const q = S_get(S, 'QB', 'O'); if (!q) return [0, 0, false];
  if (p.role !== 'OL' && p !== q && Math.abs(p.y - S.by) < 3 && p.x < q.x + 0.2) return [...toward(p, q.x - 0.75, q.y + (p.y > q.y ? 0.35 : -0.35), 0.05), true];   // pushers fit on the QB's hips
  if (p.role === 'OL') return [...toward(p, p.x + 1, p.y, 0.2), true];
  return null;
}
function tushStep(S, dt) {
  const q = S_get(S, 'QB', 'O'), b = S.ball; if (!q || b.holder !== q || S.ball.st !== 'held') return;
  const T = S.tush = S.tush || { t0: S.t, stall: 0, done: false, maxX: q.x, v: 0 }; if (T.done) return;
  const lane = (p) => Math.abs(p.y - q.y) < 3.4, el = S.t - T.t0;
  const pushers = S.P.filter((p) => p.team === 'O' && p !== q && p.role !== 'OL' && !p.down && U.dist(p, q) < 1.5 && p.x < q.x);
  const ol = S.P.filter((p) => p.team === 'O' && p.role === 'OL' && !p.down && lane(p));
  const box = S.P.filter((p) => p.team === 'D' && !p.down && lane(p) && p.x > q.x - 0.4 && p.x < q.x + 3.4);
  const f = (p, k) => p.mass * (0.55 + 0.9 * nr(p.R.STR)) * (0.6 + 0.4 * nr(k));
  let off = ol.reduce((s, p) => s + f(p, p.R.RBK || p.R.STR), 0) + pushers.reduce((s, p) => s + 0.9 * f(p, p.R.STR), 0) + f(q, q.R.BTK || q.R.STR) * 0.8;
  let def = box.reduce((s, p) => s + f(p, p.R.BSH || p.R.TAK || p.R.STR) * (p.role === 'DL' || p.role === 'DE' ? 1.15 : 0.85), 0);
  if (T.drive) off *= 1.08;
  if (el < 0.3) off *= 1.15;   // get-off: the offense knows the snap count
  const ratio = (off - def) / Math.max(1, off + def);
  T.v = U.lerp(T.v, U.clamp(ratio * 5.5 + U.gauss() * 0.5, -0.8, 2.6), 0.08);
  const dx = T.v * dt;
  // move the pile together (nobody passes through anybody)
  for (const p of [q, ...pushers, ...ol, ...box]) { p.x += dx; p.vx = T.v; p.vy *= 0.6; }
  T.maxX = Math.max(T.maxX, q.x); q.tushT = S.t; for (const p of pushers) p.pushT = S.t;
  if (T.v < 0.22) T.stall += dt; else T.stall = Math.max(0, T.stall - dt * 0.5);
  if (q.x > S.los + 2.3 && box.every((d) => d.x < q.x - 0.3)) { T.done = true; S.runPhase = true; S.msgs.push('THROUGH THE PILE!'); return; }
  if ((el > 0.6 && T.stall > 0.35) || el > 2.0) { T.done = true; S.msgs.push('FORWARD PROGRESS'); fall(q, 'stomach', 9, 'tackled'); sfx(S, 'tackle', { x: q.x, v: 0.8 }); endPlay(S, 'tackle', T.maxX); }
}
// VICTORY FORMATION: snap, the QB takes a knee, play over (forward progress where his knee went down)
function kneelStep(S) {
  const q = S_get(S, 'QB', 'O'); if (!q || S.ball.holder !== q || S.ball.st !== 'held') return;
  if (!q.kneelT && S.t - S.snapT > 0.5) { q.kneelT = S.t; q.vx = q.vy = 0; fall(q, 'knee', 9, 'kneel'); S.msgs.push('QB TAKES A KNEE'); }
  if (q.kneelT && S.t - q.kneelT > 0.6) endPlay(S, 'tackle', q.x);
}
function lateral(S, c, tgt, o) {
  o = o || {};
  const dir = c.team === 'O' ? 1 : -1, d = U.dist(c, tgt), T = U.clamp(d / 13 + 0.08, 0.2, 0.75);
  let px = tgt.x + tgt.vx * T, py = tgt.y + tgt.vy * T;
  if (tgt.route && tgt.route.path && tgt.ri < tgt.route.pts.length) { const pr = predictRoute(tgt, T); px = U.lerp(px, pr.x, 0.5); py = U.lerp(py, pr.y, 0.5); }   // he's running a set path: lead him along it
  if ((px - c.x) * dir > 0) px = c.x - dir * 0.15; // must go backward (or flat)
  const b = S.ball; b.st = 'lat'; b.holder = null; b.x = c.x; b.y = c.y; b.z = 1.1; b.vx = (px - c.x) / T; b.vy = (py - c.y) / T; b.vz = 0.5 * PHY.G * T; b.wobble = 0.15;
  S.lat = { from: c, tgt, t0: S.t, T, px, py, tried: new Set(), toss: !!o.toss };
  S.latTo = tgt;   // v38: who the last pitch went to (the tutorial counts being the trailer)
  if (S.kind === 'scrimmage' && (px - c.x) * dir > 0.4 && (S.thrown || (c.x - S.los) * dir > 0)) maybeFlag(S, 'ifp', c, 6, { spot: c.x });   // pitched forward: that's a (second / illegal) forward pass
  S.carrier = null; c.tossT = S.t;
  if (!o.toss) { S.laterals = (S.laterals || 0) + 1; S.latFrom = S.latFrom || c; S.msgs.push(c.slot === 'QB' && !S.thrown ? 'PITCH!' : 'LATERAL!'); sfx(S, 'roar', { v: 0.5 }); }
  c.vx *= 0.85; c.vy *= 0.85; sfx(S, 'throw', { v: 0.35 });
}
function latCheck(S) {
  const b = S.ball, L = S.lat; if (!L) return;
  for (const p of S.P) {
    if (p.down || L.tried.has(p) || b.z > 2.3 || p === L.from) continue;
    const dh = Math.hypot(b.x - p.x, b.y - p.y); if (dh > (p === L.tgt ? 1.2 : p.role === 'OL' || p.role === 'DL' ? 0.4 : 0.7) || (b.z > 1.9 && p !== L.tgt)) continue;   // linemen rarely get a hand on a pitch
    L.tried.add(p);
    if (p.team === L.tgt.team) {
      let pc = (p === L.tgt ? (L.toss ? 0.95 : 0.8) : p.role === 'OL' ? 0.12 : 0.6) + 0.12 * nr(p.R.CTH) - (S.setup.weather ? S.setup.weather.catchPen * 1.5 : 0);
      if (U.chance(pc)) { b.st = 'held'; b.holder = p; S.carrier = p; S.runPhase = true; if (L.toss) { S.handT = S.t; p.meshDone = true; } S.lat = null; p.vx *= 0.8; p.vy *= 0.8; p.secureT = S.t; sfx(S, 'catch', { v: 0.5 }); return; }
      b.vx *= 0.3; b.vy *= 0.3; b.vz = Math.abs(b.vz) * 0.3 + 1.2; p.bobbleT = S.t; S.msgs.push(L.toss ? 'BOBBLED THE TOSS!' : 'BOBBLED!');
    } else if (U.chance(0.12 + 0.2 * nr(p.R.CTH))) {
      b.st = 'held'; b.holder = p; S.carrier = p; S.latPick = true; S.recovered = p; S.lat = null; S.msgs.push('PICKED OFF THE LATERAL!'); return;
    }
  }
}

function throwAway(S, qb) {
  const side = qb.y >= 0 ? 1 : -1;
  // grounding: thrown away under pressure from inside the tackle box (outside the box, a pass that reaches the line is legal in all three codes)
  const inBox = Math.abs(qb.y - S.by) < 4.2;
  if (inBox && qb.x < S.los && nearestOpp(S, qb).d < 3) maybeFlag(S, 'ig', qb, 1, { spot: qb.x });
  S.atThrow = { away: true };
  const b = S.ball; b.st = 'air'; b.holder = null; b.x = qb.x; b.y = qb.y; b.z = 2;
  const tx = S.los + 6, ty = side * (PHY.HALFW + 4);
  const T = 1.1; b.vx = (tx - qb.x) / T; b.vy = (ty - qb.y) / T; b.vz = (0.5 * PHY.G * T * T - 1.5) / T;
  S.pass = { target: null, t0: S.t, T, land: { x: tx, y: ty, t: T }, thrower: qb, tried: new Set(), prev: {}, away: true };
  S.thrown = true; S.carrier = null; S.msgs.push('THROWN AWAY');
}

function ballPhysics(S, dt, deadOnly) {
  const b = S.ball;
  b.spin += dt * (b.st === 'air' ? 30 : 8);
  const windF = b.st === 'kick' ? 1 : 0.3;
  const rx = b.vx - S.wind.x * windF, ry = b.vy - S.wind.y * windF;
  const sp = Math.hypot(rx, ry, b.vz), k = PHY.DRAG * sp;
  b.vx -= k * rx * dt; b.vy -= k * ry * dt; b.vz -= (PHY.G + k * b.vz) * dt;
  const px = b.x;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (deadOnly) { if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) * 0.35; b.vx *= 0.6; b.vy *= 0.6; } return; }
  if (b.st === 'air') catchCheck(S);
  if (b.st === 'lat') { latCheck(S); if (b.st === 'lat' && b.z <= 0.12) { b.st = 'loose'; b.z = 0.12; S.latLoose = true; S.fumbleTeam = S.lat.from.team; S.lat = null; S.msgs.push('BALL ON THE GROUND!'); sfx(S, 'roar', { v: 0.8 }); } }
  if (b.st === 'kick') kickFlight(S, px);
  if (b.z <= 0.12 && b.st === 'air') {
    // ball hits the ground — incomplete (or tipped/dropped)
    b.z = 0.12; endPlay(S, 'inc', S.los); return;
  }
  if (b.st === 'loose' || (b.st === 'kick' && b.bounced)) {
    if (b.z <= 0.1) { // prolate spheroid bounce — erratic
      b.z = 0.1; b.vz = Math.abs(b.vz) * U.rand(0.25, 0.55);
      if (S.onside && S.onside.kicked && !S.onside.hop) { S.onside.hop = true; if (S.onside.dir) b.vz = Math.abs(b.vz0 || 6) * U.rand(0.7, 0.85); }   // the big first hop off the turf
      const r = U.rand(-1, 1), keep = S.onside && S.onside.kicked && !S.onside.touchR ? 0.84 : 0.6, tw = S.onside ? 0.25 : 0.5; const vx = b.vx, vy = b.vy; b.vx = (vx * keep - vy * r * tw); b.vy = (vy * keep + vx * r * tw);   // a kicked ball skips on; a fumble dies
      if (Math.hypot(b.vx, b.vy) < 0.5 && b.vz < 0.6) { b.vx = 0; b.vy = 0; b.vz = 0; }
    }
    // recovery
    // scramble: AI players near a ball on the ground dive on it; the diver reaches further, a crowd makes it a scrum
    if (b.st === 'loose' && b.z < 0.6) for (const p of S.P) if (!p.down && !p.isUser && !p.move && p.fumT == null && Math.hypot(p.x - b.x, p.y - b.y) < 1.7 && U.chance(0.04)) { const [ux, uy] = U.unit(b.x - p.x, b.y - p.y); p.move = 'dive'; p.moveT = 0.45; p.vx += ux * 3; p.vy += uy * 3; }
    if (b.st === 'loose') { let near = 0; for (const p of S.P) if (!p.down && Math.hypot(p.x - b.x, p.y - b.y) < 1.4) near++;
    if (S.onside) { const r = onsideTouch(S); if (r) return; }
    for (const p of S.P) if (b.z < 0.8 && (!S.onside || onsideOK(S, p)) && Math.hypot(p.x - b.x, p.y - b.y) < p.rad + (p.move === 'dive' ? 0.75 : 0.35) && (!p.down || p.move === 'dive') && U.chance(0.15 / Math.max(1, near * 0.6) * (0.7 + 0.6 * nr(p.R.AWR)) * (S.onside ? 0.55 + 0.5 * nr(p.R.AGI) : 1))) {
      b.st = 'held'; b.holder = p; S.recovered = p; if (!p.down) fall(p, 'stomach', 1.4); S.msgs.push(S.onside ? (p.team === 'O' ? 'KICKING TEAM RECOVERS!' : 'HANDS TEAM RECOVERS') : p.team === S.fumbleTeam ? 'RECOVERED IT' : 'TURNOVER!');
      // NFHS: a fumble that touched the ground can't be advanced -> dead at spot
      endPlay(S, 'fumble', p.x); return;
    } }
    if (Math.abs(b.y) > PHY.HALFW) { endPlay(S, 'fumble', b.x); S.fumbleOOB = true; }
  }
}

// pass interference decided from the contact that actually happened (S.piC from the collision solver) plus hand-fighting
// at the catch point; a defender who is playing the ball, or contact once the ball has arrived, is legal
function piCall(S, rcv, caught) {
  let C = S.piC && (S.piC.o === rcv || U.dist(S.piC.o, rcv) < 1.5) ? S.piC : null;
  if (!C) {   // hands-on at the catch point without a body collision: an arm-bar / grab from a defender not looking for the ball
    const dd = S.P.filter((o) => o.team === 'D' && !o.down && U.dist(o, rcv) < 0.8 && o.noLook).sort((a, b2) => U.dist(a, rcv) - U.dist(b2, rcv))[0];
    if (dd) C = { d: dd, o: rcv, force: 1, tl: 0.15, playBall: false, init: 'D', hand: true };
  }
  if (!C) return null;
  if (C.init === 'O' && C.force > 1.4) { const f = maybeFlag(S, 'opi', rcv, U.clamp(C.force / 2, 1, 2.5), { spot: S.los }); if (f) { rcv.foulT = S.t; return f; } }
  if (C.init === 'D' && !C.playBall) {
    const m = (C.hand ? 0.9 : 1.6) * (C.behind ? 1.4 : 1) * (C.tl > 0.25 ? 1.3 : 1) * (caught ? 0.4 : 1);   // a completed pass usually makes the flag moot (declined), so refs let it go more
    const f = maybeFlag(S, 'dpi', C.d, m, { spot: rcv.x }); if (f) { C.d.foulT = S.t; return f; }
  }
  return null;
}
function catchCheck(S) {
  const b = S.ball, P = S.pass;
  const cands = [];
  for (const p of S.P) {
    if (p.down || P.tried.has(p) || p === P.thrower || (p.team === 'O' && ['C', 'LG', 'RG', 'LT', 'RT'].includes(p.slot))) continue;
    if (p.stun > 0.3) continue;
    const isUserAct = p.isUser && p.uCatch && S.t - p.uCatch.t < 1.0;
    const act = isUserAct ? p.uCatch.type : 'auto';
    const big = act === 'aggr' || act === 'hawk';
    const reach = 0.85 + (big ? 0.35 : 0) + 0.2 * nr(p.R.JMP);
    const zmax = 2.25 + (big ? 0.5 * nr(p.R.JMP) + 0.2 : 0.15);
    const dh = Math.hypot(b.x - p.x, b.y - p.y);
    const prev = P.prev[p.slot + p.team] ?? 99; P.prev[p.slot + p.team] = dh;
    if (dh > reach || b.z > zmax || b.z < 0.15) continue;
    if (!(dh > prev || dh < 0.35 || b.z < 0.45)) continue; // wait for best point of contact
    cands.push({ p, dh, act, reach });
  }
  cands.sort((a, b2) => a.dh - b2.dh);
  for (const c of cands) {
    P.tried.add(c.p);
    // v32: the ball is dead the moment it touches a player who is out of bounds (sideline or beyond the end line):
    // no catch, no interception, the pass is incomplete
    if (footOut(c.p)) { S.oobInc = { p: c.p, why: c.p.x + FOOT >= 110 ? 'end' : 'side', m: bmargin(c.p), x: c.p.x, y: c.p.y, t: S.t, team: c.p.team }; if (S.kind === 'scrimmage' && !P.away && c.p.team === 'O') piCall(S, c.p, false); b.vx *= 0.3; b.vy *= 0.3; b.vz = Math.abs(b.vz) * 0.2; S.msgs.push(c.p.team === 'O' ? 'OUT OF BOUNDS · INCOMPLETE' : 'OUT OF BOUNDS'); endPlay(S, 'inc', S.los); return; }
    const close = 1 - (c.dh / c.reach) * 0.45;
    if (c.p.team === 'D') {
      const auto = c.act === 'auto';
      const vsU = P.thrower && P.thrower.isUser && !c.p.isUser, pd = vsU ? passD(S) : 1, deepB = P.T > 1.45 ? 1 : 0;
      if (!c.p.isUser && !U.chance(Math.min(0.95, (0.25 + 0.65 * nr(c.p.R.AWR)) * (vsU ? 0.85 + 0.15 * pd : 1)))) { c.p.noLook = true; continue; } // never turned to find the ball
      let pInt = (0.12 + 0.42 * nr(c.p.R.CTH)) * close * (c.act === 'hawk' ? 1.35 : auto ? 0.8 : 0.3) * (hasAb(c.p, 'hawk') ? 1.25 : 1) * (vsU ? Math.pow(pd, 0.35) * (1 + 0.1 * deepB) : 1);
      let pSwat = (0.3 + 0.45 * nr(c.p.assign && c.p.assign.type === 'zone' ? c.p.R.ZCV : c.p.R.MCV)) * close * (c.act === 'swat' ? 1.35 : auto ? 0.75 : 0.6) * (vsU ? Math.sqrt(pd) : 1);
      if (c.p.isUser && auto) { pInt *= 0.6; pSwat *= 0.8; }
      const r = Math.random();
      if (r < pInt) { procStart(S, c.p, 'int', 0); c.p.pbu = { t: S.t, kind: 'pick', x: b.x, y: b.y, z: b.z }; b.st = 'held'; b.holder = c.p; S.carrier = c.p; S.intBy = c.p; S.secure = { p: c.p, t: S.t, feet: S.setup.level === 'nfl' ? 2 : 1, int: true, m1: bmargin(c.p), mMin: bmargin(c.p), x: c.p.x, y: c.p.y }; S.msgs.push('INTERCEPTED!'); c.p.vx *= 0.6; c.p.vy *= 0.6; return; }
      if (r < pInt + pSwat) {
        c.p.pbu = { t: S.t, kind: b.z > 1.9 ? 'high' : c.dh < 0.45 ? 'punch' : 'swat', x: b.x, y: b.y, z: b.z }; if (b.z > 1.6) { c.p.vz = 2.2 + 1.2 * nr(c.p.R.JMP); c.p.inAir = true; }
        sfx(S, 'catch', { v: 0.9 }); S.pd = c.p; S.msgs.push(c.p.isUser ? 'PASS BROKEN UP' : 'Broken up');
        b.vx *= 0.25; b.vy = b.vy * 0.25 + U.rand(-2, 2); b.vz = Math.abs(b.vz) * 0.2 + U.rand(0.5, 2.5); P.tipped = true; return;
      }
    } else {
      let pc = (0.7 + 0.28 * nr(c.p.R.CTH)) * (1 - 0.2 * (c.dh / c.reach) ** 2);
      // contested?
      let cd = 99; for (const o of S.P) if (o.team === 'D' && !o.down) cd = Math.min(cd, U.dist(o, c.p));
      const contest = cd < 1.5 ? (1.5 - cd) / 1.5 : 0;
      const cit = nr(c.p.R.CIT);
      const pdU = P.thrower && P.thrower.isUser ? passD(S) : 1, deepC = P.T > 1.45 ? 1.25 : 1;
      let pen = 0.42 * contest * (1 - cit * 0.7) * pdU * deepC;
      const cm = S.cm && S.cm.tg === c.p && S.cm.owner ? S.cm : null;
      if (cm && !cm.open) { // timing the 50/50 ball
        if (cm.q == null) pen *= 1.15; else if (cm.q > 0.85) pen *= 0.35; else if (cm.q > 0.5) pen *= 0.7; else if (cm.q < 0.2) pen *= 1.35;
      }
      // a defender in phase at the catch point gets his hands on it before the receiver can secure it
      if (cd < 1.6) {
        const od = S.P.filter((o) => o.team === 'D' && !o.down && !P.tried.has(o)).sort((a, b2) => U.dist(a, c.p) - U.dist(b2, c.p))[0];
        if (od && (!od.isUser || (od.uCatch && S.t - od.uCatch.t < 1.0))) {
          const inPhase = 1 - U.dist(od, c.p) / 1.6, bh = od.uCatch && od.isUser ? 1.3 : 1;
          const pDef = (0.12 + 0.28 * nr(od.assign && od.assign.type === 'zone' ? od.R.ZCV : od.R.MCV) + 0.12 * nr(od.R.AWR)) * inPhase * pdU * deepC * bh * (c.act === 'aggr' ? 0.8 : 1) * (S.setup.bracket === c.p.slot ? 1.15 : 1);   // a receiver the defence has keyed gets extra attention
          if (U.chance(Math.min(0.55, pDef))) {
            P.tried.add(od);
            if (U.chance(0.06 + 0.14 * nr(od.R.CTH))) { b.st = 'held'; b.holder = od; S.carrier = od; S.intBy = od; S.secure = { p: od, t: S.t, feet: S.setup.level === 'nfl' ? 2 : 1, int: true, m1: bmargin(od), mMin: bmargin(od), x: od.x, y: od.y }; S.cpInt = true; S.msgs.push('INTERCEPTED!'); od.vx *= 0.6; od.vy *= 0.6; return; }
            sfx(S, 'catch', { v: 0.9 }); S.pd = od; S.msgs.push('Broken up at the catch point');
            b.vx *= 0.25; b.vy = b.vy * 0.25 + U.rand(-2, 2); b.vz = Math.abs(b.vz) * 0.2 + U.rand(0.5, 2.5); P.tipped = true; return;
          }
        }
      }
      if (c.act === 'aggr') { pen *= hasAb(c.p, 'aggr') ? 0.3 : 0.5; pc *= 0.97; pc += 0.08 * nr(c.p.R.SPC) * contest; }
      if (c.act === 'poss') { pc += 0.07 + (hasAb(c.p, 'hands') ? 0.05 : 0); }
      if (c.act === 'rac') { pen *= 1.6; pc -= 0.03; }
      if (c.act === 'auto' && c.p.isUser) pc -= 0.03;
      const bspd = Math.hypot(b.vx, b.vy, b.vz); if (bspd > 23 && c.dh < 0.5) pc -= 0.06;
      if (b.z > 2.3) pc -= 0.1 * (1 - nr(c.p.R.SPC));
      if (c.p.isUser && S.setup.pulse && S.setup.pulse.vsUser) pc -= 0.07 * S.setup.pulse.v;
      if (S.setup.weather) pc -= S.setup.weather.catchPen;
      if (cd > 3) pc += 0.12 + Math.min(0.06, (cd - 3) * 0.02); else if (cd > 2) pc += 0.06; // wide open
      if (S.setup.chem != null && (c.p.isUser || P.thrower.isUser)) pc += (S.setup.chem - 50) * 0.0018;
      if (cm && cm.q != null) pc += cm.q > 0.85 ? 0.05 : cm.q > 0.5 ? 0.02 : cm.q < 0.2 ? -0.05 : 0;
      if (S.piC && S.piC.o === c.p && S.piC.init === 'D' && !S.piC.playBall) pen += 0.22;   // arm-barred / run through before the ball got there
      pc = U.clamp(pc - pen, 0.05, cd > 3 ? 0.985 : 0.97);
      if (cd > 2.6 && b.z < 2.6) pc = Math.max(pc, 0.96 - (S.setup.weather ? S.setup.weather.catchPen : 0)); // wide open: routine catch
      if (U.chance(pc)) {
        b.st = 'held'; b.holder = c.p; S.carrier = c.p; S.caught = c.p; S.catchType = c.act; S.catchContest = contest; S.yac = { t: S.t, x: c.p.x, run: 0 };
        procStart(S, c.p, c.act, contest);
        S.secure = { p: c.p, t: S.t, feet: S.setup.level === 'nfl' ? 2 : 1, m1: bmargin(c.p), mMin: bmargin(c.p), x: c.p.x, y: c.p.y };   // in-bounds possession: the 2nd foot (NFL) must also come down in
        if (c.act === 'poss') { c.p.vx *= 0.35; c.p.vy *= 0.35; }
        else if (c.act === 'aggr') { c.p.vx *= 0.6; c.p.vy *= 0.6; }
        sfx(S, 'catch', { v: 0.7 }); S.msgs.push(contest > 0.4 ? 'CONTESTED CATCH!' : 'CAUGHT');
        if (S.kind === 'scrimmage' && !P.away) piCall(S, c.p, true);
        if (c.p.wentOOB && S.kind === 'scrimmage') maybeFlag(S, 'itouch', c.p, 1, { spot: S.los });
        return;
      } else {
        S.drop = c.p; S.dropContest = contest;
        // early contact by a trailing/undercutting defender who isn't playing the ball: pass interference
        if (S.kind === 'scrimmage' && !P.away) piCall(S, c.p, false);
        b.vx *= 0.3; b.vy *= 0.3; b.vz = Math.abs(b.vz) * 0.3 + U.rand(0, 1.5); P.tipped = true;
        if (c.p.isUser) S.msgs.push(contest > 0.4 ? 'CAN\'T HAUL IT IN' : 'DROPPED');
        return;
      }
    }
  }
}

// --------------------------------------------------------------------
//  Kicking
// --------------------------------------------------------------------
function kickStep(S, dt, inp) {
  const k = S.kick; if (!k) return;
  if (S.kind === 'punt') return ST.puntStep(S, dt, inp || S._inp);
  if (S.kind === 'fg' || S.kind === 'pat') return ST.fgStep(S, dt, inp || S._inp);
  return kickoffStep(S, dt, inp || S._inp);
}
// kickoff: meter on the tee (same slower meter as every kick), then the approach and the kick
function kickoffStep(S, dt, inp) {
  const k = S.kick, K = S_get(S, 'K', 'O'); if (!K) return;
  if (k.stage <= 2) { if (ST.meter(S, dt, inp, K)) { S.phase = 'live'; S.snapT = S.t; } return; }
  if (k.stage === 3) { k.t += dt; const dx = S.los - 0.5 - K.x, dy = -K.y, d = Math.hypot(dx, dy); K.vx = dx / (d || 1) * 6; K.vy = dy / (d || 1) * 6; if (d < 0.6 || k.t > 1.4) launchKick(S, K); }
}
function kickStepLegacy(S, dt, inp) {
  const k = S.kick; if (!k) return;
  const K = S_get(S, 'K', 'O'); const user = K && K.isUser;
  k.t += dt;
  const ice = K && hasAb(K, 'ice') ? 0.75 : 1;
  if (k.stage === 0) {
    if (user) {
      const lr = (inp.d('KeyD') || inp.d('ArrowRight') ? 1 : 0) - (inp.d('KeyA') || inp.d('ArrowLeft') ? 1 : 0);
      k.aim = U.clamp(k.aim + lr * dt * 0.18, -0.22, 0.22);
      if (inp.p('Space')) { k.stage = 1; k.t = 0; }
    }
  } else if (k.stage === 1) { // power: rises then falls
    const ph = (k.t / 1.05) % 2; k.power = ph < 1 ? ph : 2 - ph;
    if (inp.p('Space')) { k.stage = 2; k.t = 0; if (S.kind !== 'kickoff') { S.phase = 'live'; S.snapT = S.t; const H = S_get(S, 'H', 'O'); S.ball.st = 'snap'; S.ball.from = { x: S.los, y: 0, z: 0.35 }; S.ball.to = H; S.ball.sT = 0; } else { S.phase = 'live'; S.snapT = S.t; } }
  } else if (k.stage === 2) { // accuracy needle
    const PU = S.setup.pulse, pv = PU && PU.vsUser ? PU.v : 0;
    const spd = (1.8 + 1.4 * (1 - nr(K.R.KAC))) * ice * (1 + 0.7 * pv);
    k.acc = U.clamp(Math.sin(k.t * spd * Math.PI) + Math.sin(k.t * 23) * 0.12 * pv, -1, 1);
    if (inp.p('Space') || k.t > 2.2) { k.stage = 3; k.t = 0; }
  } else if (k.stage === 3) { // approach
    const spot = S.kind === 'kickoff' ? { x: S.los, y: 0 } : { x: S.los - 7, y: 0 };
    if (S.ball.st === 'snap') return;
    const dx = spot.x - 0.5 - K.x, dy = spot.y - K.y; const d = Math.hypot(dx, dy);
    K.vx = dx / (d || 1) * 6; K.vy = dy / (d || 1) * 6;
    if (d < 0.6 || k.t > 1.4) launchKick(S, K);
  }
}
function launchKick(S, K) {
  const k = S.kick; k.stage = 4;
  const R = K.R, b = S.ball;
  const leg = (hasAb(K, 'leg') ? 1.05 : 1) * (S.setup.weather ? S.setup.weather.kick : 1);
  let v = (14 + 17 * nr(R.KPW)) * (0.55 + 0.45 * k.power) * leg;
  let yaw = k.aim + k.acc * (0.05 + 0.10 * (1 - nr(R.KAC))) + U.gauss() * 0.008;
  if (k.power > 0.96) yaw += U.gauss() * 0.05; // over-swing hook
  const el = k.angle + U.gauss() * 0.02;
  b.st = 'kick'; b.holder = null; b.x = S.kind === 'kickoff' ? S.los : S.los - 7; b.y = 0; b.z = 0.25;
  b.vx = v * Math.cos(el) * Math.cos(yaw); b.vy = v * Math.cos(el) * Math.sin(yaw); b.vz = v * Math.sin(el);
  k.launched = S.t; k.v = v; sfx(S, 'kick', { v: k.power });
  K.vx *= 0.4; K.vy *= 0.4;
  if (S.kind === 'kickoff' && S.setup.onside) return onsideLaunch(S, K);
  if (S.kind === 'kickoff') {
    const land = simulateFlight(b.x, b.y, b.z, b.vx, b.vy, b.vz, 1.2, { x: S.wind.x / 0.3, y: S.wind.y / 0.3 });
    S.pass = { target: S_get(S, 'KR', 'D'), t0: S.t, T: land.t, land, tried: new Set(), prev: {}, ko: true };
    for (const p of S.P) if (p.team === 'D') p.assign = { type: 'kr' };
  }
}
function kickFlight(S, px) {
  const b = S.ball, k = S.kick;
  if (S.kind === 'punt') return ST.puntFlight(S, px);
  if (S.kind !== 'kickoff') {
    // a rusher who missed the block and carried into the kicker: running into (5) or roughing (15) the kicker
    const K = S_get(S, 'K', 'O');
    if (K && !k.kChk && k.launched != null && S.t - k.launched < 0.8 && !k.blocked) for (const p of S.P) if (p.team === 'D' && U.dist(p, K) < 0.95) { k.kChk = true; const v = Math.hypot(p.vx, p.vy); if (!(v > 4.5 && maybeFlag(S, 'rtk', p, 1, { spot: S.los }))) maybeFlag(S, 'rik', p, 1, { spot: S.los }); break; }
    // blocked kick: rusher near the ball while still low
    if (b.z < 2.3 && b.x < S.los + 1.5) for (const p of S.P) if (p.team === 'D' && Math.hypot(p.x - b.x, p.y - b.y) < 0.9) {
      b.vx *= -0.3; b.vz = 2; b.bounced = true; k.blocked = true; S.msgs.push('BLOCKED!'); endPlay(S, 'fg', b.x); return;
    }
    if (px < 110 && b.x >= 110) {
      const ay = Math.abs(b.y);
      if (Math.abs(ay - PHY.POST_HALF) < 0.14 && b.z > PHY.BAR) { // doink off the upright
        b.vy = -b.vy * 0.5; b.vx *= 0.5; k.doink = true; S.msgs.push('OFF THE UPRIGHT...');
        k.good = U.chance(0.45); k.crossed = true;
      } else if (Math.abs(b.z - PHY.BAR) < 0.12 && ay < PHY.POST_HALF) { k.good = U.chance(0.4); k.crossed = true; k.doink = true; S.msgs.push('OFF THE CROSSBAR...'); }
      else { k.good = ay < PHY.POST_HALF && b.z > PHY.BAR; k.crossed = true; k.missSide = ay >= PHY.POST_HALF ? (b.y * S.camDir > 0 ? 'wide right' : 'wide left') : (b.z <= PHY.BAR ? 'short' : ''); }
      S.msgs.push(k.good ? "IT'S GOOD!" : 'NO GOOD'); endPlay(S, 'fg', S.los);
      return;
    }
    if (b.z <= 0.1 && !k.crossed) { k.good = false; k.missSide = 'short'; S.msgs.push('NO GOOD — SHORT'); b.bounced = true; endPlay(S, 'fg', S.los); }
  } else {
    // touchback: out the back of the end zone, or dead in the end zone untouched (a returner may field it in there and kneel or bring it out)
    if (b.x > 110 || (b.x >= 100 && b.z <= 0.12 && !k.fielded)) { S.msgs.push('TOUCHBACK'); k.tb = true; endPlay(S, 'kickoff', 80); return; }
    if (Math.abs(b.y) > PHY.HALFW && b.z < 0.5) { S.msgs.push('OUT OF BOUNDS'); k.oob = true; endPlay(S, 'kickoff', 65); return; }
    // returner fields it
    const kr = S.P.filter((p) => p.team === 'D' && (p.slot === 'KR' || p.slot === 'KR2'));
    for (const r of kr) if (Math.hypot(r.x - b.x, r.y - b.y) < 1.1 && b.z < 2.2 && b.z > 0.1) {
      { const cov = S.P.find((o) => o.team === 'O' && o.slot !== 'K' && U.dist(o, r) < 1.0); if (cov && !k.kciChk) { k.kciChk = true; k.kci = maybeFlag(S, 'kci', cov, 1, { spot: b.x }); } }
      b.st = 'held'; b.holder = r; S.carrier = r; k.landed = true; k.fielded = b.x; S.msgs.push('FIELDED AT THE ' + Math.round(100 - b.x)); return;
    }
    if (b.z <= 0.1 && !b.bounced) { b.bounced = true; k.landed = true; }
    if (b.bounced) for (const r of kr) if (Math.hypot(r.x - b.x, r.y - b.y) < 0.8 && b.z < 0.6) { b.st = 'held'; b.holder = r; S.carrier = r; k.fielded = b.x; return; }
  }
}

function aiSpecial(S, p, dt) {
  const k = S.kick;
  if (S.kind === 'kickoff' || S.kind === 'punt') return ST.ai(S, p, dt);
  if (S.kind === 'kickoff') {
    if (!k || k.stage < 4) return [0, 0, false];
    if (S.carrier === p) return aiCarrier(S, p);
    if (p.team === 'O') { if (S.carrier) return pursue(S, p, S.carrier); return [1, p.startY * -0.01, true]; }
    if (S.carrier && S.carrier.team === 'D') return aiBlockFor(S, p, S.carrier);
    if (p.slot === 'KR' || p.slot === 'KR2') {
      const L = S.ball.bounced ? { x: S.ball.x, y: S.ball.y } : S.pass.land; if (p.slot === 'KR' || Math.hypot(L.x - p.x, L.y - p.y) < 6) return [...toward(p, L.x, L.y, 0.4), true];
      return [-0.3, 0, false];
    }
    return [...toward(p, p.startX + 6, p.startY, 1), false];
  }
  // FG / PAT
  if (p.team === 'D') {
    if (S.phase !== 'live') return [0, 0, false];
    const tgt = { x: S.los - 6.5, y: 0 }; const blocker = S.P.find((o) => o.team === 'O' && o.slot.startsWith('OL') && !o.eng && U.dist(o, p) < 1.3);
    if (blocker) tryEngage(S, blocker, p);
    // gap protection: a free rusher crossing the line next to a set blocker (engaged or not) is walled off in traffic —
    // he only gets through as fast as his get-off and power beat the man beside him (real FG units allow ~1-2% blocks)
    if (!p.eng && p.x > S.los - 2 && p.x < S.los + 1.2) {
      const wall = S.P.filter((o) => o.team === 'O' && o.slot.startsWith('OL') && Math.abs(o.y - p.y) < 1.45 && Math.abs(o.x - p.x) < 1.6);
      if (wall.length) {
        if (p.trafficF == null) { const pb = Math.max(...wall.map((o) => nr(o.R.PBK != null ? o.R.PBK : o.R.STR))); p.trafficF = U.clamp(0.16 + 0.45 * (Math.max(nr(p.R.STR), nr(p.R.SPD)) - pb) + U.gauss() * 0.09, 0.08, 0.75); }
        const [mx, my] = toward(p, tgt.x, tgt.y, 0.1); return [mx * p.trafficF, my * p.trafficF, false];
      }
    }
    return [...toward(p, tgt.x, tgt.y, 0.1), true];
  }
  if (p.slot.startsWith('OL')) return [-0.1, 0, false];
  if (p.slot === 'H') return [0, 0, false];
  return [0, 0, false];
}

// --------------------------------------------------------------------
//  End of play
// --------------------------------------------------------------------
function checkEnd(S) {
  const c = S.carrier;
  if (c) {
    const sc = S.secure;
    if (sc && sc.p === c && S.t - sc.t <= 0.18) sc.mMin = Math.min(sc.mMin, bmargin(c));   // replay evidence: the second foot
    if (sc && sc.p === c && S.t - sc.t <= 0.18 && sc.feet === 2 && footOut(c)) {   // went out before the second foot came down: no catch
      const b = S.ball; b.st = 'air'; b.holder = null; b.vx = c.vx * 0.3; b.vy = c.vy * 0.3; b.vz = 1.2;
      S.oobInc = { p: c, why: 'feet', m: sc.mMin, x: c.x, y: c.y, t: S.t, team: c.team }; S.caught = null; S.carrier = null; if (sc.int) S.intBy = null; S.msgs.push(sc.int ? 'NO INTERCEPTION · ONE FOOT' : 'NOT TWO FEET IN · INCOMPLETE');
      endPlay(S, 'inc', S.los); return;
    }
    if (footOut(c) && Math.abs(c.y) + FOOT >= PHY.HALFW) { endPlay(S, 'oob', c.x); return; }
    if (c.team === 'O' && c.x - FOOT <= -10) { endPlay(S, 'oob', -10); return; }   // out the back of his own end zone: safety (endPlay scores it)
    if (c.team === 'O' && (c.x >= 100 || (c.move === 'dive' && c.diveKind === 'reach' && c.x + 0.7 >= 100))) { endPlay(S, 'td', 100); return; }   // v46: the ball breaks the plane on a stretch
    if (c.team === 'D' && c.move === 'dive' && c.diveKind === 'reach' && c.x - 0.7 <= 0 && (S.intBy || S.latPick || S.kind === 'kickoff' || S.kind === 'punt')) { endPlay(S, 'td', 0); return; }
    if (c.team === 'D' && c.x <= 0 && (S.intBy || S.latPick || S.kind === 'kickoff' || S.kind === 'punt')) { endPlay(S, 'td', 0); return; }
    if (c.slot === 'QB' && !S.thrown && c.x > S.los + 0.3 && S.kind === 'scrimmage') { if (!S.runPhase && S.play.type === 'pass') { S.scrambleT = S.t; S.msgs.push('QB SCRAMBLE'); } S.runPhase = true; }
  }
}

// v35: a 2-point try played from scrimmage. Getting the ball into the end zone on a try is a CONVERSION (2 points), not
// a touchdown: the result carries R.conv and never R.td / R.defTD, so nothing downstream (score, banner, announcer,
// celebration, replay, momentum, stats) can mistake it for six points. Conversion plays don't count toward season
// yardage or touchdown totals (NCAA / NFL stat rules); they are recorded as 2-point attempts / conversions.
function convertTry(S, R) {
  const good = !!R.td && !R.turnover, def2 = !!R.defTD, st = R.stats || {}, u = S.user;
  const scorer = good ? (S.carrier || S.caught) : null, thrower = good && S.caught && S.caught.team === 'O' ? S.P.find((p) => p.slot === 'QB') : null;
  R.conv = { kind: 'two', good, def2, by: scorer ? scorer.slot : null, pass: !!(S.caught && S.caught.team === 'O') };
  R.td = false; R.defTD = false; R.twoPt = good; R.defTwo = def2;
  if (R.type === 'td') R.type = good ? 'conv' : 'conv_def';
  const ns = {};   // user stats: attempts / conversions only
  if (u && u.team === 'O' && (st.passAtt || st.rushAtt || st.targets || st.rec)) { ns.twoAtt = 1; if (good && (scorer === u || thrower === u)) ns.twoMade = 1; }
  if (u && u.team === 'D' && def2 && (S.intBy === u || S.carrier === u)) ns.defTwo = 1;
  if (u && u.team === 'D' && !good && (S.ev.tackler === u || S.pd === u || S.intBy === u)) ns.twoStop = 1;
  R.stats = ns; R.box = null;
  R.desc = typeof SCOREEV !== 'undefined' ? SCOREEV.label(SCOREEV.classify(R)) : good ? 'TWO-POINT CONVERSION GOOD' : def2 ? 'DEFENSIVE 2-POINT RETURN' : 'TWO-POINT TRY FAILED';
  R.event = typeof SCOREEV !== 'undefined' ? SCOREEV.classify(R) : null;
}

function endPlay(S, type, endX) {
  if (S.phase === 'dead') return;
  S.phase = 'dead'; S.deadT = 0; S.settledT = null; S.settled = false; sfx(S, 'whistle', {});
  const c = S.carrier, b = S.ball;
  if (b.st === 'held' && b.holder) { b.st = 'dead'; }
  if (c && c.move === 'dive' && !c.down) { if (c.inAir || c.z > 0.02) c.landFall = 'stomach'; else fall(c, 'stomach', 9, 'fall'); }   // v48: a diver still in the air finishes the dive and goes down when he lands
  const R = { kind: S.kind, type, endX, desc: '', turnover: false, td: false, defTD: false, safety: false, yards: 0, stats: {}, grade: 60 };
  const st = R.stats, u = S.user, uslot = S.userSlot;
  if (S.kind === 'scrimmage') {
    let spot = endX;
    if (type === 'inc' || type === 'penalty') spot = S.los;
    if (type === 'tackle' || type === 'oob' || type === 'slide') spot = U.clamp(endX, -10, 110);
    const cTeam = c ? c.team : (S.recovered ? S.recovered.team : 'O');
    if (S.intBy || (S.recovered && S.recovered.team === 'D')) R.turnover = true;
    // possession in the end zone is a touchdown, however the play was whistled dead
    if (c && ['tackle', 'oob', 'slide'].includes(type) && ((cTeam === 'O' && !R.turnover && spot >= 100) || (cTeam === 'D' && spot <= 0))) { type = R.type = 'td'; spot = cTeam === 'O' ? 100 : 0; }
    if (type === 'td') { if (cTeam === 'O') R.td = true; else R.defTD = true; }
    if (!R.turnover && cTeam === 'O' && type !== 'inc' && spot <= 0) { R.safety = true; type = R.type = 'safety'; }
    if (R.turnover && !R.defTD && spot >= 100) { spot = 80; R.touchback = true; } // touchback on INT in end zone (offense perspective 80 -> their 20)
    R.endX = spot; R.yards = R.turnover ? 0 : Math.round((spot - S.los) * 1) ;
    const sack = !S.thrown && c && c.slot === 'QB' && type === 'tackle' && spot < S.los && !(S.play.type === 'run' && S.play.carrier === 'QB');
    if (sack) R.sack = true;
    // pre-snap fouls with no catalog flag (practice reps): legacy 5-yard walk-off
    if (R.type === 'penalty' && !S.preFoul) { const d = S.ev.offside; R.yards = d ? 5 : -5; R.penYds = R.yards; R.endX = S.los + R.yards; R.penalty = d ? 'Offside, defense' : 'False start, offense'; R.desc = d ? 'OFFSIDE, DEFENSE · 5 YARDS' : 'FALSE START · 5 YARDS'; }
    if (R.type === 'penalty') R.grade = S.preFoul && u && S.preFoul.num === u.num && S.preFoul.by === u.team ? 25 : 58;
    // describe
    const yd = Math.abs(R.yards);
    if (R.type === 'penalty') { /* described by the penalty engine */ }
    else if (R.defTD) R.desc = S.intBy ? 'PICK SIX!' : 'DEFENSIVE TOUCHDOWN!';
    else if (R.td) R.desc = 'TOUCHDOWN!';
    else if (R.safety) R.desc = 'SAFETY!';
    else if (S.intBy) R.desc = 'INTERCEPTION';
    else if (type === 'fumble') R.desc = (S.latLoose ? 'LATERAL ON THE GROUND · ' : 'FUMBLE · ') + (S.recovered && S.recovered.team === 'D' ? 'RECOVERED BY DEFENSE' : 'OFFENSE RECOVERS');
    else if (S.latPick) R.desc = 'LATERAL PICKED OFF';
    else if (type === 'inc') R.desc = S.oobInc ? (S.oobInc.why === 'feet' ? 'INCOMPLETE · ONLY ONE FOOT IN' : S.oobInc.why === 'end' ? 'INCOMPLETE · OUT OF THE BACK OF THE END ZONE' : 'INCOMPLETE · OUT OF BOUNDS') : S.pass && S.pass.away ? 'THROWN AWAY' : (S.pd ? 'PASS BROKEN UP' : (S.drop ? 'DROPPED' : 'INCOMPLETE'));
    else if (R.sack) R.desc = 'SACK · LOSS OF ' + yd;
    else R.desc = (R.yards >= 0 ? 'GAIN OF ' : 'LOSS OF ') + yd + (type === 'oob' ? ' · OUT OF BOUNDS' : '');
    if (S.laterals && !R.turnover) R.desc += ' · ' + (S.laterals > 1 ? S.laterals + ' LATERALS' : 'LATERAL');
    // ---- user stats & grade ----
    let g = 60;
    const userCaught = S.caught === u, userCar = c === u || (S.ev.fumbleBy === u);
    if (uslot === 'QB' && u && u.team === 'O') {
      if (S.thrown && !(S.pass && S.pass.away)) { st.passAtt = 1; }
      if (S.pass && S.pass.away) { st.passAtt = 1; g = 54; }
      if (S.caught && S.caught.team === 'O') { st.comp = 1; st.passYds = R.yards; if (R.td) st.passTD = 1; g = 70 + R.yards * 1.2 + (R.td ? 18 : 0); }
      else if (S.intBy) { st.int = 1; g = 15; }
      else if (type === 'inc' && !(S.pass && S.pass.away)) g = 48;
      if (R.sack) { st.sacked = 1; g = 32; }
      if (!S.thrown && !R.sack && (c === u || S.ev.fumbleBy === u) && (S.play.type !== 'run' || S.play.carrier === 'QB')) { st.rushAtt = 1; st.rushYds = R.yards; if (R.td) st.rushTD = 1; g = 60 + R.yards * 1.6 + (R.td ? 18 : 0); }
      if (S.play.type === 'run' && S.play.carrier === 'RB') g = 62 + R.yards * 0.4;
    } else if (uslot === 'RB' && u) {
      if (userCaught) { st.rec = 1; st.recYds = R.yards; st.targets = 1; if (R.td) st.recTD = 1; g = 68 + R.yards * 1.4 + (R.td ? 18 : 0); }
      else if (userCar) { st.rushAtt = 1; st.rushYds = R.yards; if (R.td) st.rushTD = 1; g = 54 + R.yards * 2.6 + S.ev.broken * 7 + (R.td ? 18 : 0); }
      else g = 60;
      if (S.pass && S.pass.target === u && !userCaught) { st.targets = 1; g = S.drop === u && S.dropContest < 0.4 ? 30 : 52; }
      if (S.ev.fumbleBy === u) { st.fumbles = 1; g = 10; }
    } else if (['X', 'Z', 'SL', 'TE'].includes(uslot) && u && u.team === 'O') {
      if (S.pass && S.pass.target === u) st.targets = 1;
      if (userCaught) { st.rec = 1; st.recYds = R.yards; if (R.td) st.recTD = 1; g = 72 + R.yards * 1.2 + (S.catchContest > 0.4 ? 8 : 0) + (R.td ? 18 : 0); }
      else if (S.pass && S.pass.target === u) g = S.drop === u && S.dropContest < 0.4 ? 28 : (S.intBy ? 40 : 50);
      else { const sep = sepOf(S, u); g = 56 + U.clamp(sep - 1.5, 0, 4) * 3; }
      if (S.ev.fumbleBy === u) { st.fumbles = 1; g = 10; }
    } else if (OL_SLOTS.includes(uslot) && u && u.team === 'O') {
      const beat = S.ev.olBeat || 0, mine = R.sack && S.olT && (S.ev.tackler === S.olT || S.ev.assists.includes(S.olT));
      st.snaps = 1; if (S.ev.pancake) st.pancakes = 1; if (mine) st.sacksAllowed = 1; else if (beat && !S.thrown) st.pressAllowed = 1;
      if (!beat && !mine && (u.blkT || 0) > 1.2) st.keyBlocks = 1;
      g = 62 + Math.min(4, u.blkT || 0) * 5 + (S.ev.pancake ? 18 : 0) - beat * 16 - (mine ? 30 : 0) + (!S.thrown && R.yards > 4 ? 6 : 0) + (S.thrown && !R.sack ? 4 : 0);
    } else if (u && u.team === 'D') {
      const tk = S.ev.tackler === u || S.ev.assists.includes(u);
      if (tk) { st.tackles = 1; g = 72; if (R.sack) { st.sacks = 1; g = 96; } else if (R.yards < 0) { st.tfl = 1; g = 86; } else if (R.yards < 4) g = 78; }
      if (S.pd === u) { st.pd = 1; g = Math.max(g, 84); }
      if (S.intBy === u) { st.ints = 1; g = 98; if (R.defTD) st.defTD = 1; }
      if (S.ev.forcedBy === u) { st.ff = 1; g = Math.max(g, 90); }
      if (S.ev.shed && !tk) g = Math.max(g, 66);
      if (S.ev.missed) { g -= 10 * S.ev.missed; st.missed = S.ev.missed; }
      if (uslot === 'CB1' && S.caught && S.caught.slot === 'X' && u.assign && u.assign.type === 'man') { g -= 14 + R.yards * 0.6; if (R.td) g -= 15; }
      if (!tk && !S.pd && !S.intBy && R.yards > 15) g -= 6;
      if (S.ev.offside) g = 25;
      if (!tk && !S.pd && !S.intBy && type === 'inc' && uslot === 'CB1') g = Math.max(g, 66);
    }
    R.grade = U.clamp(Math.round(g), 0, 100);
    if (c && c.isUser && S.ev.broken) st.brokenTk = S.ev.broken;
    // detailed stats from the actual play
    if (st.rushAtt) st.rushLng = R.yards; if (st.rec) st.recLng = R.yards;
    if (S.drop === u && u && S.dropContest < 0.4) st.drops = 1;
    if (u && S.ev.tackler === u) st.solo = 1; else if (u && S.ev.assists.includes(u)) st.ast = 1;
    if (u && S.recovered === u && S.ev.fumbleBy && S.ev.fumbleBy.team !== u.team) st.fr = 1;
    if (S.ev.scramble) R.scramble = true;
    if (R.type !== 'penalty' && !S.setup.practice) liveFouls(S, R);
  } else if (S.kind === 'fg' || S.kind === 'pat') {
    const k = S.kick; R.good = !!k.good; R.blocked = !!k.blocked;
    const dist = Math.round(110 - (S.los - 7));
    R.dist = dist;
    if (S.kind === 'fg') { st.fgAtt = 1; if (R.good) { st.fgMade = 1; st.fgLong = dist; } }
    else { st.xpAtt = 1; if (R.good) st.xpMade = 1; }
    R.desc = R.blocked ? 'KICK BLOCKED' : R.good ? (S.kind === 'fg' ? dist + '-YARD FIELD GOAL IS GOOD' : 'PAT GOOD') : ('NO GOOD' + (k.missSide ? ' · ' + k.missSide.toUpperCase() : ''));
    if (S.kickPre) R.desc += ' · (' + PEN.name(S.kickPre.id, S.setup.level) + ' — kicked from 5 yards back)';
    R.grade = R.good ? (S.kind === 'fg' ? U.clamp(70 + (dist - 20) * 0.9, 70, 100) : 70) : (S.kind === 'fg' ? 30 : 15);
  } else if (S.kind === 'punt') {
    const k = S.kick, spot = (x) => U.clamp(x, 1, 99);
    st.punts = 1; R.puntDist = Math.round(((k.fielded != null ? k.fielded : k.landX != null ? Math.min(k.landX, 100) : endX) - S.los)); st.puntyd = R.puntDist;
    if (k.blocked) { st.puntBlocked = 1; R.blocked = true; }
    if (type === 'punt_tb') { R.retSpot = 80; R.desc = 'PUNT · TOUCHBACK'; R.grade = 55; }
    else if (type === 'punt_oob') { R.retSpot = spot(endX); R.desc = `PUNT ${Math.round(endX - S.los)} YDS · OUT OF BOUNDS AT THE ${yardName(100 - R.retSpot)}`; R.grade = R.retSpot > 90 ? 90 : 62; }
    else if (type === 'punt_fc') { R.retSpot = spot(endX); R.fc = true; R.desc = `PUNT ${Math.round(endX - S.los)} YDS · FAIR CATCH AT THE ${yardName(100 - R.retSpot)}`; R.grade = 70; }
    else if (type === 'punt_down') { R.retSpot = spot(endX); R.desc = `PUNT ${Math.round(endX - S.los)} YDS · DOWNED AT THE ${yardName(100 - R.retSpot)}`; R.grade = R.retSpot > 90 ? 95 : 72; }
    else if (type === 'td' && c && c.team === 'D') { R.retSpot = 0; R.retTD = true; R.desc = k.blocked ? 'BLOCKED PUNT RETURNED FOR A TOUCHDOWN' : 'PUNT RETURNED FOR A TOUCHDOWN'; R.grade = 15; }
    else if (type === 'td' && c && c.team === 'O') { R.kickTeamTD = true; R.desc = 'KICKING TEAM RECOVERS IN THE END ZONE — TOUCHDOWN'; R.grade = 99; }
    else if (type === 'fumble' && S.recovered && S.recovered.team === 'O' && k.blocked) { R.retSpot = spot(endX); R.desc = 'PUNT BLOCKED · KICKING TEAM RECOVERS SHORT OF THE LINE · TURNOVER ON DOWNS'; R.grade = 10; }
    else if ((type === 'fumble' && S.recovered && S.recovered.team === 'O') || (type !== 'fumble' && c && c.team === 'O')) { R.retSpot = null; R.kickTeamBall = U.clamp(endX, 1, 99); R.desc = (k.muff ? 'MUFFED PUNT · KICKING TEAM RECOVERS' : 'KICKING TEAM RECOVERS') + ' AT THE ' + yardName(100 - R.kickTeamBall); R.grade = 95; }
    else { R.retSpot = endX >= 100 ? 80 : spot(endX); R.retYds = k.fielded != null ? Math.round(k.fielded - R.retSpot) : 0; R.desc = (k.blocked ? 'PUNT BLOCKED · ' : `PUNT ${R.puntDist} YDS · `) + (endX >= 100 ? 'DOWNED IN THE END ZONE · TOUCHBACK' : `RETURN ${R.retYds} TO THE ${yardName(100 - R.retSpot)}`); R.grade = U.clamp(Math.round(60 + (R.retSpot - 60) * 0.8), 20, 92); }
    R.hang = k.hang;
  } else if (S.kind === 'kickoff') {
    const k = S.kick;
    if (!k.tb && type !== 'td' && c && c.team === 'D' && endX >= 100) { k.tb = true; S.msgs.push('DOWNED IN THE END ZONE · TOUCHBACK'); }
    if (S.onside) { R.onside = true; const who = S.recovered || c;
      if (who && who.team === 'O') { R.kickTeamBall = U.clamp(endX, 1, 99); R.desc = 'RECOVERS ITS OWN ONSIDE KICK AT THE ' + yardName(100 - R.kickTeamBall) + '!'; R.grade = 99; }
      else { R.retSpot = U.clamp(endX, 1, 99); R.desc = (S.fumbleOOB ? 'TAKES OVER: ONSIDE KICK OUT OF BOUNDS · ' : 'RECOVERS THE ONSIDE KICK · ') + 'BALL AT THE ' + yardName(100 - R.retSpot); R.grade = 20; }
    }
    else if (type === 'fumble' && S.recovered && S.recovered.team === 'O') { R.kickTeamBall = U.clamp(endX, 1, 99); R.desc = 'FUMBLE · KICKING TEAM RECOVERS AT THE ' + yardName(100 - R.kickTeamBall); R.grade = 97; }
    else if (c && c.team === 'O' && !k.tb) { R.kickTeamBall = U.clamp(endX, 1, 99); R.desc = 'KICKING TEAM RECOVERS AT THE ' + yardName(100 - R.kickTeamBall); R.grade = 96; }
    if (S.onside) { }
    else if (k.tb) { R.retSpot = 80; R.desc = 'TOUCHBACK'; R.grade = 86; }
    else if (k.oob) { R.retSpot = 65; R.desc = 'KICK OUT OF BOUNDS'; R.grade = 25; }
    else if (type === 'td') { R.retSpot = 0; R.retTD = true; R.desc = 'KICK RETURNED FOR A TOUCHDOWN'; R.grade = 20; }
    else { R.retSpot = U.clamp(endX, 1, 99); R.retYds = k.fielded != null ? Math.round(k.fielded - endX) : 0; R.desc = 'RETURNED TO THE ' + yardName(100 - R.retSpot);
      kickoffFouls(S, R); R.grade = U.clamp(Math.round(60 + (R.retSpot - 70) * 1.2), 20, 90); if (S.ev.tackler === S.user) { R.stats.tackles = 1; R.grade = 95; R.desc += ' · KICKER MAKES THE STOP!'; } }
  }
  // play-by-play record for team box scores (who caught, carried, tackled — by jersey number and slot)
  if (S.kind === 'scrimmage' && R.type !== 'penalty') {
    const n = (p) => p ? [p.slot, p.num] : null, off = (p) => p && p.team === 'O';
    R.box = { pass: !!S.thrown || !!R.sack, comp: !!(S.caught && S.caught.team === 'O'), sack: !!R.sack, int: !!S.intBy, td: !!R.td, yds: R.yards, fum: type === 'fumble' && !!R.turnover,
      rcv: S.caught && S.caught.team === 'O' ? n(S.caught) : null, car: !S.thrown && !R.sack && off(c) ? n(c) : null, tk: S.ev.tackler && S.ev.tackler.team === 'D' ? n(S.ev.tackler) : null,
      intBy: S.intBy ? n(S.intBy) : null, pd: S.pd ? n(S.pd) : null, ff: S.ev.forcedBy ? n(S.ev.forcedBy) : null, sacker: R.sack && S.ev.tackler ? n(S.ev.tackler) : null };
  }
  if (S.kind === 'scrimmage') judge(S, R);
  if (S.kind === 'scrimmage' && S.play && S.play.kneel && R.type !== 'penalty') R.desc = 'VICTORY FORMATION · QB TAKES A KNEE (' + (R.yards >= 0 ? '+' : '') + R.yards + ')';
  if (S.kind === 'scrimmage' && S.play && S.play.tush && R.type !== 'penalty' && !R.td) R.desc = 'TUSH PUSH · ' + (R.yards > 0 ? 'GAIN OF ' + R.yards : R.yards === 0 ? 'NO GAIN' : 'LOSS OF ' + -R.yards) + (R.firstDown ? ' · FIRST DOWN' : '') + ' (forward progress)';
  if (S.kind === 'scrimmage' && S.play && S.play.seq && R.type !== 'penalty') { R.trick = S.play.id; if (R.box) R.box.trick = S.play.id; R.desc = S.play.name.toUpperCase() + '! ' + R.desc; }
  if (S.kind === 'scrimmage' && S.play && (S.play.fake || S.play.direct) && R.type !== 'penalty') {   // trick plays are tagged for the log, the box score and team stats
    R.trick = S.play.id; R.fake = !!S.play.fake;
    if (S.play.fake) R.desc = (S.play.st === 'punt' ? 'FAKE PUNT! ' : 'FAKE FIELD GOAL! ') + R.desc;
    if (R.box) R.box.trick = S.play.id;
  }
  if (S.kind === 'scrimmage' && S.setup.isTry && R.type !== 'penalty') convertTry(S, R);   // v35: a try is a try, never a touchdown
  if ((S.kind === 'fg' || S.kind === 'pat') && S.flags && S.flags.some((f) => !f.enforced)) R.kickFouls = S.flags.filter((f) => !f.enforced).map((f) => ({ id: f.id, by: f.by, num: f.num, name: PEN.name(f.id, S.setup.level) }));
  S.result = R;
}
// --------------------------------------------------------------------
//  Fouls that come out of the play itself. Each check only runs when the football situation
//  happened (a hit on the passer after the release, a lineman downfield on a pass, a tackle
//  from behind...), then rolls that foul's per-opportunity probability (PEN.CAT[id].rate).
// --------------------------------------------------------------------
function liveFouls(S, R) {
  if (typeof PEN === 'undefined' || S.setup.noPen) return;
  const lvl = PEN.lv(S.setup.level), AT = S.atThrow, c = S.carrier;
  const carried = ['tackle', 'oob', 'td', 'slide'].includes(R.type) || R.td;
  // coverage fouls before the throw: phase contact with a route runner
  if (AT && !AT.away && S.icC && S.icC.t <= (S.pass ? S.pass.t0 : S.t)) { const k = S.icC; const f = maybeFlag(S, lvl === 'nfl' ? 'icon' : 'dh', k.d, U.clamp(k.force / 1.5, 1.5, 3.5), { spot: S.los }); if (f) k.d.foulT = S.t; }
  if (AT && !AT.away) {
    for (const k of AT.cov) {
      if (k.sep > 1.15) continue;
      const tight = k.sep < 0.7 ? 1.5 : 1;
      if (k.depth > 5 && lvl === 'nfl' && maybeFlag(S, 'icon', k.d, tight, { spot: S.los })) break;
      if (maybeFlag(S, 'dh', k.d, tight * (k.depth > 5 ? 0.8 : 1), { spot: S.los })) break;
    }
    // ineligible downfield: a lineman past the legal depth when the pass crosses the line
    if (AT.land > S.los + 0.5) for (const o of AT.ol) if (o.dx > idpLimit(S)) { const p = S.P.find((q) => q.num === o.num && q.team === 'O'); if (maybeFlag(S, 'idp', p, 1)) break; }
  }
  // run plays: a block finished through the whistle
  if (!S.thrown && S.engs && S.engs.length) { const e = U.pick(S.engs); if (e && e.b.team === 'O') maybeFlag(S, 'urO', e.b, 1, { spot: e.b.x }); }
  // tackle-related personal fouls
  const T = S.tk;
  if (T && T.d && carried && T.d.team === 'D') {
    maybeFlag(S, 'fm', T.d, T.hit ? 1.8 : 1, { spot: T.x });
    if (T.behind && T.speed > 3) maybeFlag(S, 'hc', T.d, 1, { spot: T.x });
    maybeFlag(S, 'ur', T.d, (T.closing > 6 ? 2.2 : T.closing > 4 ? 1.2 : 0.4) * (T.defenseless ? 3 : 1) * (T.hit ? 1.5 : 1), { spot: T.x });
  }
  if (c && c.team === 'O' && S.ev.stiffs) for (let i = 0; i < S.ev.stiffs; i++) if (maybeFlag(S, 'fmO', c, 1, { spot: c.x })) break;
  // late hit as the runner steps out of bounds (dead ball)
  if (R.type === 'oob' && c) { const d = S.P.filter((o) => o.team !== c.team && !o.down).sort((a, b) => U.dist(a, c) - U.dist(b, c))[0]; if (d && U.dist(d, c) < 2.6 && Math.hypot(d.vx, d.vy) > 3) maybeFlag(S, 'late', d, Math.hypot(d.vx, d.vy) > 5 ? 1.5 : 1, { post: true }); }
  // NCAA: a runner taunting on his way into the end zone (live-ball unsportsmanlike) wipes out the TD
  if (R.td && c && c.team === 'O' && R.yards > 25 && lvl === 'col') { const d = nearestOpp(S, c); if (d.d > 6) maybeFlag(S, 'taunt', c, 1, { spot: 100 - U.rand(2, 6) }); }
  // dead-ball unsportsmanlike conduct after the whistle (more likely after big plays and scores)
  const heat = R.td || R.defTD ? 6 : Math.abs(R.yards) >= 20 || R.turnover || R.sack ? 2.5 : 1;
  const side = U.chance(R.td ? 0.7 : 0.5) ? 'O' : 'D', culprit = U.pick(S.P.filter((p) => p.team === side && !p.isUser)) || null;
  maybeFlag(S, 'uc', culprit, heat, { by: side, post: true });
}
// collect the fouls of the play and let the rule book decide (default: the coach's choice)
function penCtx(S, R) {
  return { los: S.los, down: S.setup.down || 1, mark: S.setup.firstDownX || S.los + 10, level: S.setup.level, pass: !!S.thrown || !!(R && R.sack), comp: !!(S.caught && S.caught.team === 'O'), offAbbr: S.setup.offAbbr || 'Offense', defAbbr: S.setup.defAbbr || 'Defense' };
}
function judge(S, R) {
  const F = S.flags || []; if (!F.length || typeof PEN === 'undefined') return;
  const ctx = penCtx(S, R), raw = JSON.parse(JSON.stringify(R));
  const adj = PEN.adjudicate(ctx, R, F);
  PEN.finalize(R, ctx, adj);
  R.penRaw = raw; R.penAdj = adj; R.penCtx = ctx;
  const u = S.user; if (u && F.some((f) => f.num === u.num && f.by === u.team && !f.post) && R.type === 'penalty') R.grade = Math.min(R.grade, 28);
}
// kickoff return fouls (receiving team blocks; kicking team offside / kick-catch interference)
function kickoffFouls(S, R) {
  if (typeof PEN === 'undefined' || S.setup.noPen || R.retTD == null && R.retSpot == null) return;
  const k = S.kick; if (k.tb || k.oob) return;
  const blk = S.P.filter((p) => p.team === 'D' && p.slot !== 'KR' && p.slot !== 'KR2' && p.eng);
  // holding is judged on engaged return blockers; block-in-the-back and kick-catch interference were flagged live
  if (blk.length) maybeFlag(S, 'khold', U.pick(blk), Math.min(2, blk.length / 3), { spot: Math.min(99, (R.retSpot || 0) + U.rand(4, 18)) });
  maybeFlag(S, 'koff', U.pick(S.P.filter((p) => p.team === 'O' && p.slot !== 'K')), 1);
  const F = (S.flags || []).filter((f) => ['kci', 'kbib', 'khold', 'koff'].includes(f.id));
  if (!F.length) return;
  const lvl = S.setup.level; R.koFouls = F.map((x) => ({ id: x.id, num: x.num, name: PEN.name(x.id, lvl), by: x.by }));
  // the non-fouling team takes the better outcome. Receiving-team fouls: 10 yards from the spot of the foul (half the distance near its goal)
  const recv = F.filter((x) => x.by === 'D'), kick = F.filter((x) => x.by === 'O');
  if (recv.length && kick.length) { R.desc += ' · 🚩 OFFSETTING FOULS ON THE RETURN'; return; }
  if (recv.length) {
    const x = recv[0], yd = PEN.yds(x.id, lvl), from = Math.max(x.spot, R.retSpot || 0), gl = 100 - from, d = Math.min(yd, gl / 2), ns = Math.min(99, from + d);
    const better = R.retTD || ns > (R.retSpot || 0);
    if (better) { R.retTD = false; R.retSpot = Math.round(ns); R.desc = 'RETURN · 🚩 ' + PEN.name(x.id, lvl) + ' #' + x.num + ' (receiving team) · ' + d + ' YARDS FROM THE SPOT OF THE FOUL · BALL AT THE ' + yardName(100 - R.retSpot); }
    else R.desc += ' · ' + PEN.name(x.id, lvl) + ' declined';
    return;
  }
  const x = kick[0], yd = PEN.yds(x.id, lvl);
  if (R.retTD) { R.desc += ' · ' + PEN.name(x.id, lvl) + ' declined'; return; }
  const from = x.id === 'kci' ? Math.min(R.retSpot || 99, x.spot) : (R.retSpot || 99), ns = Math.max(1, from - yd);
  R.retSpot = Math.round(ns); R.desc += ' · 🚩 ' + PEN.name(x.id, lvl) + (x.num != null ? ' #' + x.num : '') + ' (kicking team) · ' + yd + ' YARDS · BALL AT THE ' + yardName(100 - R.retSpot);
}
function sepOf(S, u) { let d = 99; for (const o of S.P) if (o.team !== u.team) d = Math.min(d, U.dist(o, u)); return d; }
function yardName(v) { v = Math.round(v); if (v <= 0) return 'END ZONE'; if (v === 50) return '50'; return v < 50 ? 'OWN ' + v : 'OPP ' + (100 - v); }
