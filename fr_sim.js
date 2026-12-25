'use strict';
// =====================================================================
//  GAME SIMULATOR — play-by-play football, not a score generator.
//  Every snap is resolved from unit matchups (OL vs DL, QB+WR vs coverage, backs vs front),
//  situational play calling, clock, penalties, turnovers and kicking. The same stat credit
//  function (FRSIM.credit) is used for simulated snaps and for snaps you play in the engine,
//  so box scores, season totals and career stats come from one statistical framework.
// =====================================================================
const FRSIM = {
  PASS_RATE: { 'Air Raid': 0.62, Spread: 0.56, 'West Coast': 0.56, 'Pro Style': 0.52, 'Power Run': 0.43, Option: 0.38 },
  newGame(home, away, o = {}) {
    const nfl = home.id[0] === 'N';
    const side = (t, D = FR.depth(t)) => ({ t, u: FR.unitR(t, D), D, sc: 0, to: 3, ts: { pf: 0, pa: 0, yds: 0, pyds: 0, ryds: 0, plays: 0, to: 0, top: 0, c3: 0, a3: 0, c4: 0, a4: 0, rz: 0, rzt: 0, pen: 0, peny: 0, fd: 0, sacks: 0 }, used: new Set() });
    const G = { id: FR.nid('g'), nfl, H: side(home), A: side(away), q: 1, clock: 900, poss: null, ballOn: 25, down: 1, toGo: 10, log: [], drives: [], post: !!o.post, neutral: !!o.neutral, over: false, ot: 0, wx: o.wx || FRSIM.weather(home), kickoffBy: null, otPoss: 0, ps: {} };
    G.H.side = 'H'; G.A.side = 'A';
    const hfa = G.neutral ? 0 : (nfl ? 1.2 : 2.2);
    G.H.u.off += hfa; G.H.u.def += hfa;
    // opening kickoff
    for (const S of [G.H, G.A]) for (const p of FR.starters(S.t, S.D)) S.used.add(p.id);
    this.snapshot(G);
    const recv = Math.random() < 0.5 ? G.H : G.A; G.openRecv = recv.side; this.kickoff(G, this.other(G, recv));
    return G;
  },
  weather(t) { const cold = t.id[0] === 'N' ? (NFL_BY[t.abbr] || {}).cold : ['MICH', 'OSU', 'PSU', 'WIS', 'IOWA', 'MINN', 'NEB', 'BC', 'SYR', 'NDSU', 'SDST', 'MONT', 'ND', 'MSU'].includes(t.abbr); const roof = t.id[0] === 'N' && (NFL_BY[t.abbr] || {}).roof; if (roof) return { type: 'dome', temp: 72 }; const r = Math.random(); return r < 0.1 ? { type: 'rain', temp: 55 } : r < 0.14 && cold ? { type: 'snow', temp: 26 } : r < 0.22 ? { type: 'wind', temp: 50 } : { type: 'clear', temp: U.randi(cold ? 30 : 55, 85) }; },
  other(G, S) { return S === G.H ? G.A : G.H; },
  off(G) { return G.poss; }, def(G) { return this.other(G, G.poss); },
  clockStr(G) { const s = Math.max(0, Math.ceil(G.clock)); return 'Q' + (G.q > 4 ? 'OT' : G.q) + ' ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
  say(G, txt, big) { G.log.push({ q: G.q, c: this.clockStr(G), t: txt, s: G.H.sc + '-' + G.A.sc, big: !!big }); },
  // ---------------- people on the field ----------------
  pick(S, pos, wts) { const L = S.D[pos] || []; if (!L.length) return null; const ws = wts || [1]; let tot = 0; const c = L.slice(0, ws.length).map((p, i) => { const w = ws[i] * (0.55 + p.ovr / 200); tot += w; return [p, w]; }); let r = Math.random() * tot; for (const [p, w] of c) { r -= w; if (r <= 0) return p; } return c[0] && c[0][0]; },
  grp(S, map) { const k = FR.wpick(Object.keys(map), (x) => map[x]); return k; },
  defender(S, kind) {
    const m = kind === 'run' ? { LB: 0.42, S: 0.17, DT: 0.15, DE: 0.14, CB: 0.12 } : kind === 'short' ? { LB: 0.34, CB: 0.36, S: 0.24, DE: 0.04, DT: 0.02 } : { CB: 0.5, S: 0.42, LB: 0.08 };
    const pos = this.grp(S, m), w = { LB: [1.3, 1.1, 0.8, 0.3], S: [1, 0.9, 0.2], CB: [1, 0.9, 0.5, 0.2], DT: [1, 0.9, 0.3], DE: [1, 0.9, 0.3] }[pos];
    const p = this.pick(S, pos, w); if (p) S.used.add(p.id); return p;
  },
  // ---------------- shared stat credit (sim + played snaps) ----------------
  // ev: { type:'pass'|'run'|'sack'|'kneel', qb, tgt, rusher, cmp, yds, td, int, intBy, pd, tkl, ast, sackBy, fum, ffBy, frBy, lost, air }
  credit(G, O, Dd, ev) {
    const post = G.post, A = (p, k, v) => FR.addStat(p, k, v, post), M = (p, k, v) => FR.maxStat(p, k, v, post);
    const ts = O.ts, dts = Dd.ts;
    if (ev.type === 'pass') {
      A(ev.qb, 'att', 1); if (ev.tgt) A(ev.tgt, 'tgt', 1);
      if (ev.cmp) { A(ev.qb, 'cmp', 1); A(ev.qb, 'pyd', ev.yds); A(ev.tgt, 'rec', 1); A(ev.tgt, 'recyd', ev.yds); M(ev.tgt, 'recLng', ev.yds); if (ev.yac) A(ev.tgt, 'yac', ev.yac); if (ev.yds >= 20) A(ev.tgt, 'big', 1); if (ev.td) { A(ev.qb, 'ptd', 1); A(ev.tgt, 'rectd', 1); } ts.pyds += ev.yds; ts.yds += ev.yds; }
      if (ev.int) { A(ev.qb, 'int', 1); A(ev.intBy, 'dint', 1); if (ev.intTD) A(ev.intBy, 'dtd', 1); ts.to++; }
      if (ev.pd) A(ev.pd, 'pd', 1);
    } else if (ev.type === 'sack') {
      A(ev.qb, 'sacked', 1); A(ev.sackBy, 'sck', 1); A(ev.sackBy, 'prs', 1); A(ev.sackBy, 'tkl', 1); A(ev.sackBy, 'tfl', 1); ts.yds += ev.yds; dts.sacks++;
    } else if (ev.type === 'run') {
      A(ev.rusher, 'car', 1); A(ev.rusher, 'ryd', ev.yds); M(ev.rusher, 'rLng', ev.yds); if (ev.td) A(ev.rusher, 'rtd', 1); ts.ryds += ev.yds; ts.yds += ev.yds;
      if (ev.yds < 0 && ev.tkl) A(ev.tkl, 'tfl', 1);
    }
    if (ev.tkl && ev.type !== 'sack') A(ev.tkl, 'tkl', 1);
    if (ev.ast) { A(ev.ast, 'tkl', 1); A(ev.ast, 'ast', 1); }
    if (ev.fum) { A(ev.fumBy, 'fum', 1); if (ev.ffBy) A(ev.ffBy, 'ff', 1); if (ev.lost) { A(ev.frBy, 'fr', 1); ts.to++; } }
    ts.plays++;
  },
  // ---------------- kicking ----------------
  kickoff(G, K) {
    const R = this.other(G, K), nfl = G.nfl; G.poss = R; G.kickoffBy = K;
    const kr = this.pick(R, 'WR', [0, 0, 0, 1]) || this.pick(R, 'HB', [0, 1]);
    const kk = this.pick(K, 'K'); FR.addStat(kk, 'ko', 1, G.post);
    if (Math.random() < (nfl ? 0.62 : 0.55)) { FR.addStat(kk, 'ktb', 1, G.post); this.setBall(G, nfl ? 35 : 25); this.say(G, `${K.t.abbr} kickoff · touchback`); return; }
    let y = Math.round(U.clamp(22 + FR.gauss() * 6, 8, 45)); let td = false;
    if (Math.random() < 0.006) { y = 100; td = true; } else if (Math.random() < 0.03) y += U.randi(15, 40);
    if (kr) { FR.addStat(kr, 'krt', 1, G.post); FR.addStat(kr, 'kryd', td ? 100 : y, G.post); R.used.add(kr.id); }
    if (td) { if (kr) FR.addStat(kr, 'krtd', 1, G.post); this.say(G, `${FR.short(kr)} KICKOFF RETURN TOUCHDOWN!`, true); this.score(G, R, 6); this.pat(G, R); return; }
    this.setBall(G, U.clamp(y, 1, 99)); this.say(G, `${K.t.abbr} kickoff · ${kr ? FR.short(kr) : 'returner'} returns to the ${this.yl(G.ballOn)}`);
    G.clock -= 6;
  },
  yl(b) { return b <= 50 ? 'own ' + b : 'opp ' + (100 - b); },
  setBall(G, on) { G.inRZ = on >= 80; G.ballOn = on; G.down = 1; G.toGo = Math.min(10, 100 - on); G.driveStart = { on, t: G.clock, q: G.q, plays: 0, yds: 0 }; },
  score(G, S, n) { S.sc += n; S.ts.pf += n; this.other(G, S).ts.pa += n; },
  pat(G, S) {
    const k = this.pick(S, 'K'), late = G.q >= 4 && G.clock < 600, diff = S.sc - this.other(G, S).sc;
    // v34: the try follows the shared rules (no try when decided / NFL sudden death, forced two in college OT2+, the CPU chart)
    const opt = G.flow ? GAMEFLOW.tryOptions(G.flow, this.sc(G), S.side, this.other(G, S).side, !G.ot && G.q >= 4 && G.clock <= 0) : { kick: true };
    if (!opt) { if (!this.otCheck(G)) this.kickoff(G, S); return; }
    const goTwo = !opt.kick || (G.flow ? GAMEFLOW.cpuTry(G.flow, { diff, q: G.q, clock: G.clock }) === 'two' : late && [-2, -5, -10, 1, -1, 5].includes(diff - 1)) && Math.random() < 0.85;
    if (goTwo) { const ok = Math.random() < 0.47 + (S.u.off - this.other(G, S).u.def) * 0.006; if (ok) this.score(G, S, 2); this.say(G, `${S.t.abbr} two-point try ${ok ? 'GOOD' : 'fails'}`); }
    else { const pct = (G.nfl ? 0.955 : 0.94) + ((k ? k.ovr : 70) - 75) * 0.0015; const ok = Math.random() < pct; FR.addStat(k, 'xpa', 1, G.post); if (ok) { FR.addStat(k, 'xpm', 1, G.post); this.score(G, S, 1); } else this.say(G, `${S.t.abbr} extra point NO GOOD`); }
    if (G.q > 4 && G.nfl) { /* handled in otCheck */ }
    if (!this.otCheck(G)) this.kickoff(G, S);
  },
  fg(G, S) {
    const k = this.pick(S, 'K'), dist = 100 - G.ballOn + 17, kr = k ? k.ovr : 70;
    const wx = G.wx.type === 'wind' ? 0.06 : G.wx.type === 'snow' ? 0.08 : G.wx.type === 'rain' ? 0.04 : 0;
    const pct = U.clamp(1.04 - Math.max(0, dist - 22) * (0.0145 - (kr - 75) * 0.00018) - wx, 0.05, 0.99);
    const ok = Math.random() < pct; FR.addStat(k, 'fga', 1, G.post); G.clock -= 5;
    if (ok) { FR.addStat(k, 'fgm', 1, G.post); FR.maxStat(k, 'fgLng', dist, G.post); this.score(G, S, 3); this.say(G, `${FR.short(k)} ${dist}-yd field goal is GOOD`, dist >= 50); this.endDrive(G, 'FG'); if (!this.otCheck(G)) this.kickoff(G, S); }
    else { this.say(G, `${FR.short(k)} ${dist}-yd field goal is NO GOOD`); this.endDrive(G, 'Missed FG'); this.turnover(G, Math.max(20, G.ballOn - 7)); }
  },
  punt(G, S) {
    const p = this.pick(S, 'P'), pr = p ? p.ovr : 70, net = Math.round(U.clamp(40 + (pr - 75) * 0.25 + FR.gauss() * 6, 22, 62)), gross = net + U.randi(2, 9);
    FR.addStat(p, 'punts', 1, G.post); FR.addStat(p, 'puntyd', gross, G.post); G.clock -= 7;
    let spot = G.ballOn + net; let tb = false; if (spot >= 100) { spot = 80; tb = true; FR.addStat(p, 'ptb', 1, G.post); }
    FR.addStat(p, 'puntnet', tb ? Math.max(0, 80 - G.ballOn) : net, G.post);
    if (!tb && gross - net > 1) { const R = this.other(G, S), pr2 = this.pick(R, 'WR', [0, 0, 1, 1]) || this.pick(R, 'CB', [0, 0, 1]); if (pr2) { FR.addStat(pr2, 'prt', 1, G.post); FR.addStat(pr2, 'pryd', gross - net, G.post); R.used.add(pr2.id); } }
    this.say(G, `${FR.short(p)} punts ${gross} yds${tb ? ' · touchback' : ''}`); this.endDrive(G, 'Punt');
    this.turnover(G, spot);
  },
  turnover(G, spotOff) {
    if (G.ot && !G.over) { if (!G.nfl) { this.otCheck(G); return; } this.otEnd(G, G.poss.side); if (G.over) return; }
    G.poss = this.other(G, G.poss); this.setBall(G, U.clamp(100 - Math.round(spotOff), 1, 99)); },
  endDrive(G, res) { if (G.driveStart) G.drives.push({ t: G.poss.side, res, plays: G.driveStart.plays, yds: G.driveStart.yds, q: G.q }); },
  // ---------------- one snap ----------------
  call(G) {
    const S = G.poss, D = this.other(G, S), lead = S.sc - D.sc, late = G.q >= 4 && G.clock < 360, half = G.q === 2 && G.clock < 120;
    if (G.down === 4) {
      const fgDist = 100 - G.ballOn + 17, need = G.toGo;
      const goFor = (late && lead < 0) || (need <= 1 && G.ballOn >= 40 && Math.random() < 0.55) || (need <= 3 && G.ballOn >= 60 && G.ballOn < 68 && Math.random() < 0.45) || (need <= 2 && G.ballOn >= 50 && Math.random() < 0.25);
      if (fgDist <= (G.nfl ? 57 : 52) && !(late && lead < -3) && !(goFor && need <= 1)) return 'fg';
      if (goFor) return Math.random() < (need <= 2 ? 0.4 : 0.75) ? 'pass' : 'run';
      return 'punt';
    }
    if (late && lead > 0 && G.clock < 120 && G.down < 4) return 'kneel';
    let pr = this.PASS_RATE[(FR.Co(S.t.oc) || {}).off || S.t.scheme[0]] || 0.54;
    if (G.down === 3 && G.toGo >= 6) pr = 0.86; else if (G.down === 3 && G.toGo <= 2) pr = 0.42; else if (G.down === 1) pr -= 0.05;
    if (late && lead < 0) pr = Math.max(pr, 0.78); if (late && lead > 7) pr = Math.min(pr, 0.3); if (half) pr = Math.max(pr, 0.7);
    if (G.wx.type === 'snow' || G.wx.type === 'wind') pr -= 0.07;
    return Math.random() < pr ? 'pass' : 'run';
  },
  snap(G, forced) {
    if (G.over) return;
    const S = G.poss, D = this.other(G, S), kind = forced || this.call(G);
    if (kind === 'fg') return this.fg(G, S);
    if (kind === 'punt') return this.punt(G, S);
    if (G.driveStart) G.driveStart.plays++;
    const qb = this.pick(S, 'QB'); S.used.add(qb && qb.id);
    if (kind === 'kneel') { G.clock -= 40; G.ballOn -= 1; G.down++; G.toGo++; this.say(G, `${FR.short(qb)} kneels`); return this.afterSnap(G, -1, false); }
    // penalties: the shared catalog (penalties.js) at accepted-per-snap rates. An accepted live-ball foul replaces the play
    // (its stats never count, as in a real box score); dead-ball fouls are enforced from the current (succeeding) spot.
    if (typeof PEN !== 'undefined') {
      const lvl = G.nfl ? 'nfl' : 'college', F = PEN.simFouls({ level: lvl, los: G.ballOn, pass: kind === 'pass', yards: 0, disc: { O: PEN.teamDisc(S.t.abbr), D: PEN.teamDisc(D.t.abbr) } });
      const f = F[0];
      if (f) {
        const ctx = { los: G.ballOn, down: G.down, mark: G.ballOn + G.toGo, level: lvl, pass: kind === 'pass' }, st = PEN.enforce(f, ctx, null), by = f.by === 'O' ? S : D, nm = PEN.name(f.id, lvl);
        by.ts.pen++; by.ts.peny += Math.abs(Math.round(st.y || 0)); G.clock -= 4;
        this.say(G, `🚩 ${nm} · ${by.t.abbr}${st.safety ? ' · in the end zone, SAFETY' : ' · ' + PEN.stText(st, ctx)}`);
        if (st.safety) { this.score(G, D, 2); this.endDrive(G, 'Safety'); G.lastSafety = true; if (G.ot && !G.nfl) { this.end(G); return; } if (!this.otCheck(G)) { this.setBall(G, 20); this.punt(G, S); } return; }
        if (st.possChange) { this.endDrive(G, 'Downs'); return this.turnover(G, U.clamp(st.ballOn, 1, 99)); }
        G.ballOn = U.clamp(Math.round(st.ballOn), 1, 99); G.inRZ = G.inRZ || G.ballOn >= 80;
        if (st.firstDown) { G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); } else { G.down = U.clamp(st.down, 1, 4); G.toGo = Math.max(1, ctx.mark - G.ballOn); }
        return;
      }
    }
    const Ou = S.u, Du = D.u, wxp = G.wx.type === 'rain' ? 0.04 : G.wx.type === 'snow' ? 0.06 : G.wx.type === 'wind' ? 0.05 : 0;
    const fat = (G.q - 1) * 0.004;
    if (kind === 'pass') {
      const pres = U.clamp(0.066 + (Du.dl - Ou.ol) * 0.0035 + (G.down === 3 ? 0.018 : 0), 0.025, 0.16);
      if (Math.random() < pres) {
        const yds = -U.randi(4, 10), sb = this.pick(D, this.grp(D, { DE: 0.56, DT: 0.2, LB: 0.2, S: 0.04 }), [1, 0.85, 0.4]) || this.defender(D, 'run');
        D.used.add(sb && sb.id); const fum = Math.random() < 0.09;
        const ev = { type: 'sack', qb, sackBy: sb, yds };
        if (fum) { ev.fum = true; ev.fumBy = qb; ev.ffBy = sb; ev.lost = Math.random() < 0.5; ev.frBy = ev.lost ? this.defender(D, 'run') : null; }
        this.credit(G, S, D, ev); G.ballOn += yds; G.clock -= 32;
        this.say(G, `${FR.short(qb)} SACKED by ${FR.short(sb)} for ${yds}${ev.fum ? ' · FUMBLE' + (ev.lost ? ', recovered by ' + D.t.abbr : '') : ''}`, ev.lost);
        if (ev.lost) { this.endDrive(G, 'Fumble'); return this.turnover(G, G.ballOn); }
        return this.afterSnap(G, yds, false);
      }
      // target and depth
      // pressure that did not become a sack: a hurry credited to a pass rusher
      if (Math.random() < U.clamp(0.17 + (Du.dl - Ou.ol) * 0.004, 0.06, 0.32)) { const hr = this.pick(D, this.grp(D, { DE: 0.55, DT: 0.25, LB: 0.2 }), [1, 0.8, 0.3]); if (hr) { FR.addStat(hr, 'prs', 1, G.post); D.used.add(hr.id); } }
      const tpos = this.grp(S, { WR: 0.62 + (S.t.scheme[0] === 'Air Raid' ? 0.08 : 0), TE: 0.2, HB: 0.18 });
      const tgt = tpos === 'WR' ? this.pick(S, 'WR', [1.3, 1, 0.68, 0.18, 0.08]) : tpos === 'TE' ? this.pick(S, 'TE', [1, 0.25]) : this.pick(S, 'HB', [1, 0.35]);
      S.used.add(tgt && tgt.id);
      const room = 100 - G.ballOn, dr = Math.random(), depth = dr < 0.6 ? 'short' : dr < 0.88 ? 'mid' : 'deep';
      let air = depth === 'short' ? U.randi(-2, 9) : depth === 'mid' ? U.randi(10, 19) : U.randi(20, 45);
      const cov = Du.db * 0.7 + Du.lb * 0.3, tr = tgt ? tgt.ovr : 65;
      let pc = 0.695 + (G.nfl ? 0 : 0.02) + (Ou.qb - 75) * 0.0055 + (tr - cov) * 0.0042 - (Du.dl - Ou.ol) * 0.0016 - (depth === 'mid' ? 0.11 : depth === 'deep' ? 0.3 : 0) - wxp - fat + ((G.wx.temp || 60) < 32 ? -0.02 : 0);
      pc = U.clamp(pc, 0.18, 0.9);
      const pint = U.clamp(0.021 + (cov - Ou.qb) * 0.0007 + (depth === 'deep' ? 0.022 : depth === 'mid' ? 0.008 : 0) + (G.q >= 4 && S.sc < D.sc - 8 ? 0.012 : 0), 0.006, 0.07);
      const r = Math.random(); G.clock -= 6;
      if (r < pint) {
        const ib = this.pick(D, this.grp(D, { CB: 0.47, S: 0.4, LB: 0.13 }), [1, 0.9, 0.3]); D.used.add(ib && ib.id);
        const ret = U.randi(0, 22), intTD = Math.random() < 0.06, spot = U.clamp(G.ballOn + air - ret, 1, 99);
        this.credit(G, S, D, { type: 'pass', qb, tgt, int: true, intBy: ib, intTD });
        this.say(G, `${FR.short(qb)} INTERCEPTED by ${FR.short(ib)}${intTD ? ' — PICK SIX!' : ''}`, true); this.endDrive(G, 'INT');
        if (intTD) { this.score(G, D, 6); G.poss = D; return this.pat(G, D); }
        return this.turnover(G, Math.min(spot, 99));
      }
      if (r < pint + pc) {
        air = Math.min(air, room);
        const yac = Math.max(0, Math.round((G.nfl ? 0 : 0.8) + (depth === 'short' ? 3.6 : depth === 'mid' ? 3 : 4) + FR.gauss() * 3.2 + (tr - cov) * 0.05)) + (Math.random() < 0.03 ? U.randi(10, 50) : 0);
        let yds = Math.min(room, air + yac); const td = G.ballOn + yds >= 100;
        const tk = td ? null : this.defender(D, depth === 'short' ? 'short' : 'deep'), ast = !td && Math.random() < 0.22 ? this.defender(D, 'short') : null;
        const ev = { type: 'pass', qb, tgt, cmp: true, yds, td, yac: Math.max(0, yds - air), tkl: tk, ast: ast !== tk ? ast : null };
        if (!td && Math.random() < 0.007) { ev.fum = true; ev.fumBy = tgt; ev.ffBy = tk; ev.lost = Math.random() < 0.55; ev.frBy = ev.lost ? this.defender(D, 'short') : null; }
        this.credit(G, S, D, ev); G.clock -= U.randi(18, 34) * (G.nfl ? 1 : 0.8);
        this.say(G, `${FR.short(qb)} to ${FR.short(tgt)} for ${yds}${td ? ' · TOUCHDOWN' : ''}${ev.fum ? ' · FUMBLE' + (ev.lost ? ' lost' : '') : ''}`, td || yds >= 30);
        if (ev.lost) { this.endDrive(G, 'Fumble'); return this.turnover(G, G.ballOn + yds); }
        return this.afterSnap(G, yds, td);
      }
      const pd = Math.random() < 0.33 ? this.pick(D, this.grp(D, { CB: 0.58, S: 0.3, LB: 0.12 }), [1, 0.9, 0.3]) : null;
      this.credit(G, S, D, { type: 'pass', qb, tgt, cmp: false, pd });
      this.say(G, `${FR.short(qb)} incomplete${tgt ? ' to ' + FR.short(tgt) : ''}${pd ? ' · broken up by ' + FR.short(pd) : ''}`);
      return this.afterSnap(G, 0, false);
    }
    // run
    const qbRun = qb && (qb.r.SPD || 60) > 80 ? 0.2 : 0.07;
    const rp = Math.random() < qbRun ? 'QB' : 'HB', rusher = rp === 'QB' ? qb : this.pick(S, 'HB', [1.6, 0.6, 0.1]); S.used.add(rusher && rusher.id);
    const mean = (G.nfl ? 4.1 : 4.6) + (Ou.ol * 0.6 + (rusher ? rusher.ovr : 70) * 0.4 - (Du.dl * 0.55 + Du.lb * 0.45)) * 0.085 - wxp * 8 + (G.toGo <= 2 ? -0.6 : 0);
    let yds = Math.round(mean + FR.gauss() * 3.9 - 0.5);
    if (Math.random() < (G.nfl ? 0.033 : 0.045) + ((rusher ? rusher.ovr : 70) - 75) * 0.0012) yds += U.randi(10, 55);
    yds = Math.min(yds, 100 - G.ballOn); const td = G.ballOn + yds >= 100;
    const tk = td ? null : this.defender(D, 'run'), ast = !td && Math.random() < 0.32 ? this.defender(D, 'run') : null;
    const ev = { type: 'run', rusher, yds, td, tkl: tk, ast: ast !== tk ? ast : null };
    if (!td && Math.random() < 0.0085 + (G.wx.type === 'rain' || G.wx.type === 'snow' ? 0.006 : 0)) { ev.fum = true; ev.fumBy = rusher; ev.ffBy = tk; ev.lost = Math.random() < 0.52; ev.frBy = ev.lost ? this.defender(D, 'run') : null; }
    this.credit(G, S, D, ev); G.clock -= U.randi(30, 41) * (G.nfl ? 1 : 0.8);
    this.say(G, `${FR.short(rusher)} runs for ${yds}${td ? ' · TOUCHDOWN' : ''}${ev.fum ? ' · FUMBLE' + (ev.lost ? ' lost' : '') : ''}`, td || yds >= 25);
    if (ev.lost) { this.endDrive(G, 'Fumble'); return this.turnover(G, G.ballOn + yds); }
    return this.afterSnap(G, yds, td);
  },
  afterSnap(G, yds, td) {
    const S = G.poss; if (G.driveStart) G.driveStart.yds += yds;
    if (td) { this.score(G, S, 6); this.endDrive(G, 'TD'); if (G.inRZ) S.ts.rzt++; return this.pat(G, S); }
    const wasRZ = G.ballOn >= 80; G.ballOn += yds;
    if (G.ballOn <= 0) { this.say(G, 'SAFETY', true); this.score(G, this.other(G, S), 2); this.endDrive(G, 'Safety'); G.lastSafety = true; if (G.ot && !G.nfl) { this.end(G); return; } if (!this.otCheck(G)) { this.setBall(G, 20); this.punt(G, S); } return; }
    if (!G.inRZ && G.ballOn >= 80) { S.ts.rz++; G.inRZ = true; }
    if (G.down === 3) S.ts.a3++; if (G.down === 4) S.ts.a4++;
    if (yds >= G.toGo) { if (G.down === 3) S.ts.c3++; if (G.down === 4) S.ts.c4++; S.ts.fd++; G.down = 1; G.toGo = Math.min(10, 100 - G.ballOn); return; }
    G.toGo -= yds; G.down++;
    if (G.down > 4) { this.say(G, `Turnover on downs · ${S.t.abbr}`); this.endDrive(G, 'Downs'); this.turnover(G, G.ballOn); }
  },
  // ---------------- clock, quarters, overtime (v34: GAMEFLOW rules — NFL 2025 OT, college OT with forced two / shootout) ----------------
  sc(G) { return { H: G.H.sc, A: G.A.sc }; },
  flowOf(G) { return G.flow || (G.flow = GAMEFLOW.create(G.nfl ? 'nfl' : 'college', { post: G.post })); },
  tick(G) {
    if (G.clock > 0 || G.over) return;
    if (G.q < 4) { G.q++; G.clock = 900; this.say(G, 'End of quarter ' + (G.q - 1)); if (G.q === 3) { const R = G.openRecv === 'H' ? G.A : G.H; this.kickoff(G, this.other(G, R)); } return; }
    const F = this.flowOf(G);
    if (G.ot) { const r = GAMEFLOW.otClockOut(F, this.sc(G), ['H', 'A']); if (r.over) return this.end(G); return this.otPlan(G, r.plan); }
    const plan = GAMEFLOW.endOfRegulation(F, this.sc(G), ['H', 'A'], Math.random() < 0.5 ? 'H' : 'A');
    if (plan.final) return this.end(G);
    this.otPlan(G, plan);
  },
  otPlan(G, plan) {
    G.ot = plan.ot; G.q = 4 + plan.ot; G.otPoss = 0; G.H.to = G.A.to = plan.timeouts; this.say(G, plan.ot > 1 ? 'OVERTIME ' + plan.ot : 'OVERTIME', true);
    if (plan.mode === 'kickoff') { const R = plan.receive === 'H' ? G.H : G.A; G.clock = plan.clock; this.kickoff(G, this.other(G, R)); G.otFirst = G.poss; G.otSide = R.side; return; }
    G.clock = 9999; G.poss = plan.first === 'H' ? G.H : G.A; G.otFirst = G.poss; G.otSide = plan.first;
    if (plan.mode === 'shootout') return this.shootout(G);
    this.setBall(G, plan.start);
  },
  // college OT3+: alternating 2-point plays until one converts and the other doesn't
  shootout(G) {
    const F = this.flowOf(G); let guard = 0;
    while (!G.over && guard++ < 40) {
      const S = G.poss, D = this.other(G, S), ok = Math.random() < 0.47 + (S.u.off - D.u.def) * 0.006;
      if (ok) this.score(G, S, 2); this.say(G, `${S.t.abbr} two-point play ${ok ? 'GOOD' : 'fails'}`);
      const r = GAMEFLOW.otPossEnd(F, this.sc(G), ['H', 'A'], S.side);
      if (r.over) return this.end(G);
      G.poss = (r.plan ? r.plan.first : r.next) === 'H' ? G.H : G.A; if (r.plan) G.ot = r.plan.ot, G.q = 4 + r.plan.ot;
    }
    if (!G.over) this.end(G);
  },
  // NFL OT: a possession ended (score, turnover, punt)
  otEnd(G, side) {
    const F = this.flowOf(G), r = GAMEFLOW.otPossEnd(F, this.sc(G), ['H', 'A'], side);
    if (r.over) this.end(G);
  },
  // a scoring play / safety in OT. Returns true when OT logic placed the ball (college) or ended the game (no kickoff)
  otCheck(G) {
    if (!G.ot || G.over) return false;
    const F = this.flowOf(G), side = G.poss.side;
    if (G.nfl) {
      const first = !Object.keys(F.otHad).length, lead = G.H.sc !== G.A.sc;
      if (F.sudden && lead) { this.end(G); return true; }
      if (first && lead && G.lastSafety) { G.lastSafety = false; this.end(G); return true; }
      this.otEnd(G, side); return G.over;
    }
    const r = GAMEFLOW.otPossEnd(F, this.sc(G), ['H', 'A'], side);
    if (r.over) { this.end(G); return true; }
    if (r.plan) { this.otPlan(G, r.plan); return true; }
    G.poss = r.next === 'H' ? G.H : G.A; this.setBall(G, r.start); return true;
  },
  end(G) { if (G.over) return; G.over = true; this.say(G, `FINAL · ${G.A.t.abbr} ${G.A.sc}, ${G.H.t.abbr} ${G.H.sc}`, true); },
  step(G) {
    if (G.over) return;
    const before = G.clock, S = G.poss; this.snap(G); this.tick(G);
    if (S === G.poss || true) S.ts.top += Math.max(0, before - G.clock);
    if (G.q > 8) this.end(G);
  },
  simDrive(G) { const S = G.poss; let n = 0; while (!G.over && G.poss === S && n++ < 40) this.step(G); },
  run(G) { let n = 0; while (!G.over && n++ < 600) this.step(G); if (!G.over) this.end(G); return G; },
  // ---------------- finish: appearances, player of the game, injuries ----------------
  finalize(G) {
    for (const S of [G.H, G.A]) for (const id of S.used) { const p = FR.P(id); if (p) FR.addStat(p, 'gp', 1, G.post); }
    const best = []; for (const S of [G.H, G.A]) for (const id of S.used) { const p = FR.P(id); if (!p) continue; const s = G.post ? p.stp : p.st; best.push([p, this.gameScore(p, G)]); }
    best.sort((a, b) => b[1] - a[1]); G.pog = best[0] ? best[0][0].id : null;
    G.winner = G.H.sc > G.A.sc ? G.H.t.id : G.A.sc > G.H.sc ? G.A.t.id : null;
    return G;
  },
  // snapshot-based game score: uses the difference in season stats captured at kickoff
  gameScore(p, G) { const b = G.ps[p.id] || {}, s = G.post ? p.stp : p.st, d = (k) => (s[k] || 0) - (b[k] || 0); return d('pyd') * 0.04 + d('ptd') * 4 - d('int') * 3 + d('ryd') * 0.1 + d('rtd') * 6 + d('recyd') * 0.1 + d('rectd') * 6 + d('tkl') * 0.8 + d('sck') * 4 + d('dint') * 5 + d('fgm') * 1.5; },
  snapshot(G) { for (const S of [G.H, G.A]) for (const p of FR.roster(S.t.id)) G.ps[p.id] = Object.assign({}, G.post ? p.stp : p.st); },
  box(G, p) { const b = G.ps[p.id] || {}, s = G.post ? p.stp : p.st, o = {}; for (const k in s) { const v = (s[k] || 0) - (b[k] || 0); if (v) o[k] = k.endsWith('Lng') ? s[k] : v; } return o; },
};
