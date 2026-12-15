'use strict';
// =====================================================================================
//  LEAGUE — the single season-statistics database for Career Mode (NFL + college).
//
//  Each career owns a league universe (all 32 NFL rosters + the 84 college programs, built
//  with the franchise universe code). Every game of the league is simulated play by play
//  (FRSIM) and every snap credits real players through FRSIM.credit; your own games are
//  credited from the match's actual play-by-play box (same credit function). Leaderboards,
//  team statistics, award races and final awards ALL read from this one database — there is
//  no second set of numbers. Stored per career in IndexedDB (gzip), so it survives reloads.
// =====================================================================================
const LEAGUE = {
  U: null, key: null, loading: null, saving: null,
  lgOf(C) { return C && C.level === 'nfl' ? 'N' : C && C.level === 'college' ? 'C' : null; },
  id(C) { if (!C.lgId) C.lgId = 'L' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); return C.lgId; },
  ready(C) { return !!(this.U && C && this.key === this.id(C)); },
  with(fn) { const prev = FR.U; FR.U = this.U; try { return fn(); } finally { FR.U = prev; } },
  year(C) { return TEAMSTATS.year(C); },

  // ---------------- storage (IndexedDB) ----------------
  idb() { return new Promise((res, rej) => { if (typeof indexedDB === 'undefined') return rej(new Error('no idb')); const r = indexedDB.open('rtg-league', 1); r.onupgradeneeded = () => r.result.createObjectStore('lg'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async get(k) { const db = await this.idb(); return new Promise((res) => { const q = db.transaction('lg').objectStore('lg').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); },
  async put(k, v) { const db = await this.idb(); return new Promise((res) => { const tx = db.transaction('lg', 'readwrite'); tx.objectStore('lg').put(v, k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); }); },
  async save() { if (!this.U) return; const k = this.key, U_ = this.U; const prev = FR.U; FR.U = U_; let s; try { s = await FR.pack(); } finally { FR.U = prev; } await this.put(k, s); },
  queueSave() { clearTimeout(this.saving); this.saving = setTimeout(() => this.save().catch(() => { }), 400); },

  // load this career's league (or build it the first time). Returns a promise; callers re-render when it resolves.
  load(C) {
    if (!this.lgOf(C)) return Promise.resolve(null);
    const k = this.id(C); if (this.key === k && this.U) return Promise.resolve(this.U);
    if (this.loading && this.loading.k === k) return this.loading.p;
    const p = (async () => {
      let U_ = null; try { const s = await this.get(k); if (s) { const prev = FR.U; try { U_ = await FR.unpack(s); } finally { FR.U = prev; } } } catch (e) { U_ = null; }
      if (U_) this.hydrate(U_); else U_ = this.build(C);
      this.U = U_; this.key = k; this.sync(C); this.queueSave(); this.loading = null; return U_;
    })();
    this.loading = { k, p }; return p;
  },
  build(C) {
    const prev = FR.U; let U_;
    // imported NFL players are veterans (Madden carries no ages); this year's rookies come from the real draft class placed at league start
    try { FR.U = null; const mk = FR.newUniverse.bind(FR); U_ = FR.U = mk({ year: this.year(C), mode: 'career', noRealDraft: true }); for (const p of Object.values(U_.players)) if (p.team && p.team[0] === 'N' && p.real) { p.exp = Math.max(1, p.exp || 0); p.age = Math.max(p.age || 23, 23); }
      if (typeof FRNFL !== 'undefined' && FRNFL.realDraft && typeof REAL_POLL !== 'undefined' && this.year(C) === REAL_POLL.y + 1) { try { FRNFL.realDraft(this.year(C)); } catch (e) { /* draft data unavailable */ } }
      U_.kind = 'career-league'; } finally { FR.U = prev; }
    U_.lg = { year: this.year(C), lvl: this.lgOf(C), week: 0, userId: null, aw: {}, finals: [], played: {}, teamHist: {} };
    for (const t of Object.values(U_.teams)) t.lss = this.zeroTeam();
    return U_;
  },
  // the save slimmer drops empty arrays/objects (FR.slim); restore the league's own fields after loading
  hydrate(U_) {
    U_.lg = Object.assign({ year: 0, lvl: null, week: 0, userId: null }, U_.lg || {});
    for (const k of ['aw', 'played', 'teamHist']) U_.lg[k] = U_.lg[k] || {};
    U_.lg.finals = U_.lg.finals || [];
    for (const t of Object.values(U_.teams)) t.lss = Object.assign(this.zeroTeam(), t.lss || {});
    return U_;
  },
  zeroTeam() { return { g: 0, w: 0, l: 0, t: 0, pf: 0, pa: 0, yds: 0, pyds: 0, ryds: 0, plays: 0, to: 0, top: 0, c3: 0, a3: 0, c4: 0, a4: 0, rz: 0, rzt: 0, pen: 0, peny: 0, fd: 0, sacks: 0, oyds: 0, opyds: 0, oryds: 0, oplays: 0, oto: 0, oc3: 0, oa3: 0, orz: 0, orzt: 0, osacks: 0, otop: 0 }; },

  // keep the league in step with the career: season rollover, your player and your team
  sync(C) {
    if (!this.ready(C)) return; const U_ = this.U, L = U_.lg, y = this.year(C), lvl = this.lgOf(C);
    if (L.year !== y) this.rollover(C, y);
    L.lvl = lvl;
    this.with(() => {
      const P = C.player, tid = lvl === 'N' ? 'N' + C.pro.team : 'C' + C.col.abbr;
      const posMap = { HB: 'HB', QB: 'QB', WR: 'WR', TE: 'TE', DE: 'DE', DT: 'DT', LB: 'LB', CB: 'CB', S: 'S', K: 'K', P: 'P', OL: { LT: 'OT', RT: 'OT', LG: 'OG', RG: 'OG', C: 'C' }[P.olSlot] || 'OG' };
      let me = L.userId && FR.P(L.userId);
      if (!me) { me = FR.genPlayer({ pos: posMap[P.pos] || P.pos, ovr: Math.max(40, CAREER.ovr ? CAREER.ovr(C) : 70), age: (C.pro && C.pro.age) || 20, team: 'FA' }); me.me = 1; FR.add(me); L.userId = me.id; }
      me.fn = P.first; me.ln = P.last; me.pos = posMap[P.pos] || P.pos; me.ovr = Math.round(CAREER.ovr ? CAREER.ovr(C) : me.ovr); me.me = 1; me.exp = lvl === 'N' ? (C.pro.exp || 0) : 0; me.yr = C.col ? C.col.year : 0; me.ap = P.ap;
      if (me.team !== tid && FR.T(tid)) FR.move(me, tid);
      me.num = P.num;
    });
  },
  me() { return this.U && this.U.lg.userId ? this.U.players[this.U.lg.userId] : null; },
  rollover(C, y) {
    const U_ = this.U, L = U_.lg;
    this.with(() => {
      // keep the finished season's team table, then archive every player's season line (college and NFL stay separate: l = 'C' / 'N')
      L.teamHist[L.year] = Object.fromEntries(Object.values(U_.teams).filter((t) => t.lss && t.lss.g).map((t) => [t.id, t.lss]));
      FR.archiveSeason();
      for (const t of Object.values(U_.teams)) { t.lss = this.zeroTeam(); t.rec = t.id[0] === 'N' ? { w: 0, l: 0, t: 0, dw: 0, dl: 0 } : { w: 0, l: 0, cw: 0, cl: 0 }; }
      for (const p of Object.values(U_.players)) { if (!p.me) { p.age = (p.age || 22) + 1; if (p.exp != null) p.exp++; } }
    });
    L.prevYear = L.year; L.year = y; U_.year = y; L.week = 0; L.aw = {}; L.played = {};
  },

  // ---------------- games ----------------
  // simulate a league game play by play; returns [homeScore, awayScore]
  sim(home, away, o = {}) {
    if (!this.U) return null; const h = this.U.teams[home], a = this.U.teams[away]; if (!h || !a) return null;
    return this.with(() => {
      const G = FRSIM.newGame(h, a, { post: !!o.post, neutral: !!o.neutral }); FRSIM.run(G); FRSIM.finalize(G);
      this.book(h, G.H.ts, G.A.ts, G.H.sc, G.A.sc); this.book(a, G.A.ts, G.H.ts, G.A.sc, G.H.sc);
      return [G.H.sc, G.A.sc];
    });
  },
  book(t, ts, opp, pf, pa) {
    const s = t.lss || (t.lss = this.zeroTeam());
    s.g++; if (pf > pa) s.w++; else if (pf < pa) s.l++; else s.t++;
    for (const k of ['yds', 'pyds', 'ryds', 'plays', 'to', 'top', 'c3', 'a3', 'c4', 'a4', 'rz', 'rzt', 'pen', 'peny', 'fd', 'sacks']) s[k] += ts[k] || 0;
    s.pf += pf; s.pa += pa;
    for (const k of ['yds', 'pyds', 'ryds', 'plays', 'c3', 'a3', 'rz', 'rzt', 'sacks', 'top']) s['o' + k] += opp[k] || 0;
    s.oto += opp.to || 0;
  },
  // your game: replay the match's play-by-play box through the same credit function
  recordUser(C, M, opp, home, post) {
    if (!this.ready(C) || !M) return; this.sync(C);
    const U_ = this.U, lvl = this.lgOf(C), us = lvl === 'N' ? 'N' + C.pro.team : 'C' + C.col.abbr, them = (lvl === 'N' ? 'N' : 'C') + opp;
    const tu = U_.teams[us], tt = U_.teams[them]; if (!tu || !tt) return;
    const gk = (C.season ? C.season.year || C.calYear : '') + ':' + (C.season ? C.season.gi : '') + ':' + opp; if (U_.lg.played[gk]) return; U_.lg.played[gk] = 1;
    this.with(() => {
      const me = this.me();
      // the user's universe player is never an automatic pick: only plays the game says were his are credited to him
      const depthNoMe = (t) => { const D = FR.depth(t), o = {}; for (const k in D) o[k] = Array.isArray(D[k]) ? D[k].filter((p) => p !== me) : D[k]; return o; };
      const before = me ? Object.assign({}, post ? (me.stp || {}) : (me.st || {})) : null;
      const side = (t) => ({ t, D: depthNoMe(t), used: new Set(), ts: { pf: 0, pa: 0, yds: 0, pyds: 0, ryds: 0, plays: 0, to: 0, top: 0, c3: 0, a3: 0, c4: 0, a4: 0, rz: 0, rzt: 0, pen: 0, peny: 0, fd: 0, sacks: 0 }, u: FR.unitR(t) });
      const S = { us: side(tu), them: side(tt) }, G = { post: !!post }, A = (p, k, v) => { if (p) FR.addStat(p, k, v, !!post); };
      const grp = (slot) => /^QB/.test(slot) ? 'QB' : /^(RB|HB|FB)/.test(slot) ? 'HB' : /^TE/.test(slot) ? 'TE' : /^(X|Z|SL|WR)/.test(slot) ? 'WR' : null;
      const byRef = (Sd, ref, fall) => { if (ref) { const g = grp(String(ref[0])); const L = g && Sd.D[g]; const m = L && L.find((p) => +p.num === +ref[1]); if (m) return m; } return fall(); };
      const pk = (Sd, pos, w) => FRSIM.pick(Sd, pos, w);
      let tdUs = 0, tdThem = 0;
      for (const b of M.box || []) {
        if (!b || b.o == null) continue;
        const O = b.o ? S.us : S.them, D = b.o ? S.them : S.us, u = b.u || {}, mine = (keys) => me && keys.some((k) => u[k]);
        const qb = b.o && mine(['passAtt', 'comp', 'passYds']) ? me : pk(O, 'QB'); if (qb) O.used.add(qb.id);
        const ev = { type: b.sack ? 'sack' : b.pass ? 'pass' : 'run', qb, yds: b.yds || 0, td: !!b.td };
        if (b.sack) ev.sackBy = !b.o && mine(['sacks']) ? me : pk(D, FRSIM.grp(D, { DE: 0.55, DT: 0.25, LB: 0.2 }), [1, 0.8, 0.3]);
        else if (b.pass) {
          ev.tgt = b.o && mine(['rec', 'targets', 'recYds']) ? me : byRef(O, b.rcv, () => pk(O, FRSIM.grp(O, { WR: 0.62, TE: 0.2, HB: 0.18 }), [1.3, 1, 0.68, 0.18]));
          ev.cmp = !!b.comp; if (b.int) { ev.int = true; ev.intBy = !b.o && mine(['ints']) ? me : pk(D, FRSIM.grp(D, { CB: 0.47, S: 0.4, LB: 0.13 }), [1, 0.9, 0.3]); ev.cmp = false; }
          if (!b.comp && !b.int && Math.random() < 0.35) ev.pd = !b.o && mine(['pd']) ? me : FRSIM.defender(D, 'deep');
          if (b.comp) ev.yac = Math.max(0, Math.round((b.yds || 0) * (0.3 + Math.random() * 0.35)));
        } else ev.rusher = b.o && mine(['rushAtt', 'rushYds']) ? me : byRef(O, b.car, () => pk(O, 'HB', [1, 0.35]) || qb);
        if (!b.td && !b.int && (b.comp || ev.type === 'run' || ev.type === 'sack') && ev.type !== 'sack') ev.tkl = !b.o && mine(['tackles']) ? me : FRSIM.defender(D, ev.type === 'run' ? 'run' : 'short');
        if (!b.o && mine(['tfl']) && ev.type === 'run') ev.tkl = me;
        if (b.fum) { ev.fum = true; ev.fumBy = ev.rusher || ev.tgt || qb; ev.lost = true; ev.ffBy = !b.o && mine(['ff']) ? me : ev.tkl || FRSIM.defender(D, 'run'); ev.frBy = FRSIM.defender(D, 'run'); }
        for (const p of [ev.tgt, ev.rusher, ev.sackBy, ev.intBy, ev.tkl, ev.pd]) if (p) (p.team === O.t.id ? O : D).used.add(p.id);
        FRSIM.credit(G, O, D, ev);
        if (b.td) { if (b.o) tdUs++; else tdThem++; }
      }
      // kicking: your own kicking line when you are the kicker; otherwise the points left after touchdowns
      const sc = M.score || { us: 0, them: 0 };
      for (const [Sd, pts, td, isMe] of [[S.us, sc.us, tdUs, me && me.pos === 'K'], [S.them, sc.them, tdThem, false]]) {
        const k = isMe ? me : pk(Sd, 'K'); if (!k) continue; Sd.used.add(k.id);
        if (isMe) { A(k, 'fga', M.stats.fgAtt || 0); A(k, 'fgm', M.stats.fgMade || 0); A(k, 'xpa', M.stats.xpAtt || 0); A(k, 'xpm', M.stats.xpMade || 0); if (M.stats.fgLong) FR.maxStat(k, 'fgLng', M.stats.fgLong, !!post); continue; }
        const xp = Math.min(td, Math.max(0, pts - td * 6)), fg = Math.max(0, Math.floor((pts - td * 6 - xp) / 3));
        A(k, 'xpa', td); A(k, 'xpm', xp); A(k, 'fga', fg + (Math.random() < 0.25 ? 1 : 0)); A(k, 'fgm', fg); if (fg) FR.maxStat(k, 'fgLng', U.randi(24, 50), !!post);
      }
      if (me && Object.keys(M.stats || {}).length) S.us.used.add(me.id);
      // reconcile: the user's line for this game equals the game's own stat sheet (M.stats), the same numbers the career shows
      if (me && M.stats) {
        const ms = M.stats, now = post ? (me.stp || {}) : (me.st || {}), got = (k) => (now[k] || 0) - (before[k] || 0);
        const map = { cmp: 'comp', att: 'passAtt', pyd: 'passYds', ptd: 'passTD', car: 'rushAtt', ryd: 'rushYds', rtd: 'rushTD', fum: 'fumbles', rec: 'rec', recyd: 'recYds', rectd: 'recTD', tgt: 'targets', tkl: 'tackles', sck: 'sacks', tfl: 'tfl', ff: 'ff', fr: 'fr', pd: 'pd', dtd: 'defTD' };
        map[me.pos === 'QB' ? 'int' : 'dint'] = 'ints';
        for (const k in map) { const d = (ms[map[k]] || 0) - got(k); if (d) { A(me, k, d); if (k === 'pyd') { S.us.ts.pyds += d; S.us.ts.yds += d; } else if (k === 'ryd') { S.us.ts.ryds += d; S.us.ts.yds += d; } } }
      }
      for (const Sd of [S.us, S.them]) for (const id of Sd.used) A(FR.P(id), 'gp', 1);
      S.us.ts.top = Math.round(3600 * S.us.ts.plays / Math.max(1, S.us.ts.plays + S.them.ts.plays)); S.them.ts.top = 3600 - S.us.ts.top;
      if (M.penBox) { S.us.ts.pen = M.penBox.us.n; S.us.ts.peny = M.penBox.us.y; S.them.ts.pen = M.penBox.them.n; S.them.ts.peny = M.penBox.them.y; }
      this.book(tu, S.us.ts, S.them.ts, sc.us, sc.them); this.book(tt, S.them.ts, S.us.ts, sc.them, sc.us);
    });
  },
  // after every week: refresh the award races (keeping last week's order for movement) and save
  week(C) {
    if (!this.ready(C)) return; const L = this.U.lg; L.week++;
    const lg = this.lgOf(C), cur = {};
    for (const a of this.awards(lg)) cur[a.id] = this.race(a, 5).map((r) => r.p.id);
    L.aw = { prev: L.aw && L.aw.cur ? L.aw.cur : {}, cur, wk: L.week };
    this.queueSave();
  },

  // ---------------- queries (the only way UI and awards read numbers) ----------------
  teamOf(p) { return this.U.teams[p.team]; },
  seasonLine(p, y) {
    if (y == null || y === this.U.lg.year) return p.st || {};
    const c = (p.car || []).find((x) => x.y === +y); return c ? c.s || {} : null;
  },
  careerLine(p, lg) { const T = {}; for (const c of p.car || []) { if (lg && c.l !== lg) continue; for (const k in c.s || {}) T[k] = /Lng$/.test(k) ? Math.max(T[k] || 0, c.s[k]) : (T[k] || 0) + c.s[k]; } const s = p.st || {}; const t = this.teamOf(p); if (!lg || (t && t.id[0] === lg)) for (const k in s) T[k] = /Lng$/.test(k) ? Math.max(T[k] || 0, s[k]) : (T[k] || 0) + s[k]; return T; },
  // every player in a league with a stat line for the requested scope
  players(o) {
    const out = [], lg = o.lg || 'N';
    for (const p of Object.values(this.U.players)) {
      let t = this.teamOf(p), s;
      if (o.scope === 'career') { s = this.careerLine(p, lg); if (!t || t.id[0] !== lg) { const last = (p.car || []).filter((c) => c.l === lg).slice(-1)[0]; if (!last) continue; t = this.U.teams[lg + last.t] || t; } }
      else if (o.year && o.year !== this.U.lg.year) { const c = (p.car || []).find((x) => x.y === +o.year && x.l === lg); if (!c) continue; s = c.s || {}; t = this.U.teams[lg + c.t] || t; }
      else { if (!t || t.id[0] !== lg) continue; s = p.st || {}; }
      if (!s || !t) continue;
      if (o.team && t.abbr !== o.team) continue;
      if (o.conf && t.conf !== o.conf) continue;
      if (o.pos && !(o.pos === 'OL' ? ['OT', 'OG', 'C'].includes(p.pos) : o.pos === 'DL' ? ['DE', 'DT'].includes(p.pos) : o.pos === 'DB' ? ['CB', 'S'].includes(p.pos) : p.pos === o.pos)) continue;
      out.push({ p, t, s });
    }
    return out;
  },
  teams(o) {
    const lg = o.lg || 'N', y = o.year || this.U.lg.year, cur = y === this.U.lg.year, hist = this.U.lg.teamHist[y] || {};
    const take = {}; // takeaways and defensive counts summed from the same player lines
    for (const p of Object.values(this.U.players)) { const t = this.teamOf(p); if (!t || t.id[0] !== lg) continue; const s = cur ? p.st : ((p.car || []).find((c) => c.y === +y && c.l === lg) || {}).s; if (!s) continue; const k = cur ? t.id : lg + ((p.car || []).find((c) => c.y === +y) || {}).t; const a = take[k] || (take[k] = { dint: 0, ff: 0, fr: 0, dtd: 0, krtd: 0, fgm: 0, fga: 0, xpm: 0, xpa: 0, puntyd: 0, punts: 0, puntnet: 0 }); for (const x in a) a[x] += s[x] || 0; }
    return Object.values(this.U.teams).filter((t) => t.id[0] === lg && (!o.conf || t.conf === o.conf)).map((t) => ({ t, s: Object.assign({}, cur ? t.lss : hist[t.id] || this.zeroTeam(), take[t.id] || {}) })).filter((r) => r.s.g);
  },
  // ---------------- formulas shared by tables and awards ----------------
  F: {
    pct: (a, b) => b ? a / b * 100 : 0,
    rate: (s) => FR.rating(s) || 0, // NFL passer rating
    eff: (s) => s.att ? (8.4 * (s.pyd || 0) + 330 * (s.ptd || 0) + 100 * (s.cmp || 0) - 200 * (s.int || 0)) / s.att : 0, // NCAA passing efficiency
    ypa: (s) => s.att ? (s.pyd || 0) / s.att : 0,
    ypc: (s) => s.car ? (s.ryd || 0) / s.car : 0,
    ypr: (s) => s.rec ? (s.recyd || 0) / s.rec : 0,
    scrim: (s) => (s.ryd || 0) + (s.recyd || 0),
    tot: (s) => (s.tkl || 0), solo: (s) => Math.max(0, (s.tkl || 0) - (s.ast || 0)),
  },
  // production scores (per position family) used by awards; all inputs are the season line
  prod(p, s) {
    const n = (k) => s[k] || 0, pos = p.pos;
    const pass = n('pyd') * 0.04 + n('ptd') * 4 - n('int') * 3 - n('sacked') * 0.4 + (n('att') >= 40 ? (this.F.rate(s) - 88) * 0.9 : 0);
    const rush = n('ryd') * 0.1 + n('rtd') * 6 - n('fum') * 2, recv = n('recyd') * 0.1 + n('rectd') * 6 + n('rec') * 0.4;
    const def = n('sck') * 5 + n('dint') * 6 + n('ff') * 4 + n('fr') * 2.5 + n('tfl') * 1.6 + n('tkl') * 0.45 + n('pd') * 1.4 + n('dtd') * 6 + n('prs') * 0.5;
    const kick = n('fgm') * 3 - (n('fga') - n('fgm')) * 3 + n('xpm') * 0.5;
    return { pass, rush, recv, off: pass + rush + recv, def, kick, all: pos === 'K' || pos === 'P' ? kick * 0.5 : ['DE', 'DT', 'LB', 'CB', 'S'].includes(pos) ? def : pass + rush + recv };
  },
  winPct(t) { const s = t.lss || {}; return s.g ? (s.w + s.t * 0.5) / s.g : 0.5; },

  // ---------------- awards (both leagues) ----------------
  awards(lg) { return lg === 'C' ? this.AW_C : this.AW_N; },
  // rank candidates for an award from the shared database
  race(a, n) {
    if (!this.U) return [];
    const lg = a.lg, rows = [];
    for (const p of Object.values(this.U.players)) {
      const t = this.teamOf(p); if (!t || t.id[0] !== lg) continue;
      if (a.pos && !a.pos.includes(p.pos)) continue;
      const s = p.st || {}; if (!(s.gp > 0)) continue;
      if (a.rookie && !(lg === 'N' && (p.exp || 0) === 0)) continue;
      if (a.elig && !a.elig.call(this, p, s, t)) continue;
      const sc = a.score.call(this, p, s, t); if (!(sc > 0)) continue;
      rows.push({ p, t, s, sc });
    }
    if (a.coach) return this.coachRace(lg, n);
    rows.sort((x, y) => y.sc - x.sc);
    return rows.slice(0, n || 5);
  },
  coachRace(lg, n) {
    const teams = Object.values(this.U.teams).filter((t) => t.id[0] === lg && t.lss && t.lss.g);
    const exp = (t) => { const r = FR.unitR ? this.with(() => FR.unitR(t)) : { off: 75, def: 75 }; return U.clamp(0.5 + ((r.off + r.def) / 2 - (lg === 'N' ? 78 : 70)) * 0.035, 0.1, 0.9); };
    const rows = teams.map((t) => { const c = this.U.coaches[t.hc] || {}; const wp = this.winPct(t), e = exp(t); return { p: { id: 'coach' + t.id, fn: c.fn || 'Head', ln: c.ln || 'Coach', pos: 'HC', ovr: c.ovr || 70, coach: true }, t, s: t.lss, sc: (wp - e) * 100 + wp * 20 + t.lss.g * 0.3, extra: { wp, e } }; });
    return rows.sort((a, b) => b.sc - a.sc).slice(0, n || 5);
  },
  // award table: id, name, league, position filter, eligibility, score (season stats + team), statline keys
  init() {
    const L = this, P = (p, s) => L.prod(p, s), avail = (s, t) => Math.min(1, (s.gp || 0) / Math.max(1, t.lss.g || 1));
    const OFF = ['QB', 'HB', 'WR', 'TE'], DEF = ['DE', 'DT', 'LB', 'CB', 'S'];
    this.AW_N = [
      { id: 'mvp', n: 'NFL Most Valuable Player', lg: 'N', pos: OFF.concat(DEF), score: (p, s, t) => (P(p, s).all * (p.pos === 'QB' ? 1.15 : DEF.includes(p.pos) ? 0.72 : 0.85)) * (0.55 + L.winPct(t) * 0.9) * avail(s, t), why: 'production × team winning × availability (QB-weighted, as voters do)' },
      { id: 'opoy', n: 'Offensive Player of the Year', lg: 'N', pos: OFF, score: (p, s, t) => P(p, s).off * (p.pos === 'QB' ? 0.8 : 1.05) * avail(s, t), why: 'offensive production; non-QB yards and TDs weigh more' },
      { id: 'dpoy', n: 'Defensive Player of the Year', lg: 'N', pos: DEF, score: (p, s, t) => P(p, s).def * avail(s, t), why: 'sacks, takeaways, TFL, pressures, tackles' },
      { id: 'oroy', n: 'Offensive Rookie of the Year', lg: 'N', pos: OFF, rookie: true, score: (p, s, t) => P(p, s).off * avail(s, t), why: 'rookies only (first NFL season)' },
      { id: 'droy', n: 'Defensive Rookie of the Year', lg: 'N', pos: DEF, rookie: true, score: (p, s, t) => P(p, s).def * avail(s, t), why: 'rookies only (first NFL season)' },
      { id: 'cpoy', n: 'Comeback Player of the Year', lg: 'N', pos: OFF.concat(DEF), elig: (p, s) => { const prev = (p.car || []).filter((c) => c.l === 'N' && c.y === L.U.lg.year - 1)[0]; return !!prev && (prev.gp <= 8 || L.prod(p, prev.s || {}).all < 0.55 * L.prod(p, s).all); },
        score: (p, s, t) => { const prev = (p.car || []).filter((c) => c.l === 'N' && c.y === L.U.lg.year - 1)[0]; return (P(p, s).all - L.prod(p, prev.s || {}).all * 0.7) * avail(s, t) + (prev.gp <= 8 ? 20 : 0); }, why: 'needs a down or injury-shortened previous NFL season in this league' },
      { id: 'coy', n: 'Coach of the Year', lg: 'N', coach: true, score: () => 1, why: 'wins above preseason expectation (roster strength)' },
      { id: 'bqb', n: 'Best Quarterback', lg: 'N', pos: ['QB'], score: (p, s, t) => P(p, s).pass + P(p, s).rush * 0.6, why: 'passing value + rushing' },
      { id: 'brb', n: 'Best Running Back', lg: 'N', pos: ['HB'], score: (p, s) => P(p, s).rush + P(p, s).recv * 0.7, why: 'rushing + receiving' },
      { id: 'bwr', n: 'Best Wide Receiver', lg: 'N', pos: ['WR'], score: (p, s) => P(p, s).recv, why: 'receiving' },
      { id: 'bte', n: 'Best Tight End', lg: 'N', pos: ['TE'], score: (p, s) => P(p, s).recv, why: 'receiving' },
      { id: 'bdl', n: 'Best Defensive Lineman', lg: 'N', pos: ['DE', 'DT'], score: (p, s) => P(p, s).def, why: 'sacks, pressures, TFL' },
      { id: 'blb', n: 'Best Linebacker', lg: 'N', pos: ['LB'], score: (p, s) => P(p, s).def, why: 'tackles, TFL, takeaways' },
      { id: 'bdb', n: 'Best Defensive Back', lg: 'N', pos: ['CB', 'S'], score: (p, s) => P(p, s).def + (s.pd || 0) * 0.6, why: 'interceptions, passes defended, tackles' },
    ];
    const team = (t) => 0.6 + L.winPct(t) * 0.8;
    this.AW_C = [
      { id: 'heisman', n: 'Heisman Trophy', lg: 'C', pos: OFF.concat(DEF), score: (p, s, t) => P(p, s).all * (p.pos === 'QB' ? 1.1 : DEF.includes(p.pos) ? 0.6 : 0.95) * team(t) * avail(s, t), why: 'most outstanding player: production × team success (skill positions favoured, as in real voting)' },
      { id: 'maxwell', n: 'Maxwell Award', lg: 'C', pos: OFF.concat(DEF), score: (p, s, t) => P(p, s).all * (DEF.includes(p.pos) ? 0.7 : 1) * (0.8 + L.winPct(t) * 0.4), why: 'best all-around player' },
      { id: 'wcamp', n: 'Walter Camp Award', lg: 'C', pos: OFF.concat(DEF), score: (p, s, t) => P(p, s).all * (DEF.includes(p.pos) ? 0.75 : 1) * team(t), why: 'player of the year' },
      { id: 'obrien', n: "Davey O'Brien Award", lg: 'C', pos: ['QB'], score: (p, s) => P(p, s).pass + (s.att >= 60 ? (L.F.eff(s) - 130) * 0.6 : 0) + P(p, s).rush * 0.4, why: 'best quarterback (efficiency-weighted)' },
      { id: 'doak', n: 'Doak Walker Award', lg: 'C', pos: ['HB'], score: (p, s) => P(p, s).rush + P(p, s).recv * 0.5, why: 'best running back' },
      { id: 'bilet', n: 'Biletnikoff Award', lg: 'C', pos: ['WR', 'TE'], score: (p, s) => P(p, s).recv, why: 'best receiver' },
      { id: 'outland', n: 'Outland Trophy', lg: 'C', pos: ['OT', 'OG', 'C', 'DT'], score: (p, s, t) => p.pos === 'DT' ? P(p, s).def * 1.2 : ((p.ovr - 60) * 2 + (t.lss.plays ? (t.lss.yds / t.lss.plays - 5) * 18 : 0)) * (s.gp || 0) / Math.max(1, t.lss.g), why: 'best interior lineman: DT production; OL by unit yards/play and rating (OL have no individual stats)' },
      { id: 'lombardi', n: 'Lombardi Award', lg: 'C', pos: ['DE', 'DT', 'LB'], score: (p, s) => (s.sck || 0) * 6 + (s.tfl || 0) * 2.2 + (s.prs || 0) * 0.7 + (s.ff || 0) * 3, why: 'best lineman/linebacker: sacks, TFL, pressures' },
      { id: 'bednarik', n: 'Chuck Bednarik Award', lg: 'C', pos: DEF, score: (p, s) => P(p, s).def, why: 'best defensive player' },
      { id: 'butkus', n: 'Butkus Award', lg: 'C', pos: ['LB'], score: (p, s) => P(p, s).def, why: 'best linebacker' },
      { id: 'thorpe', n: 'Jim Thorpe Award', lg: 'C', pos: ['CB', 'S'], score: (p, s) => (s.dint || 0) * 8 + (s.pd || 0) * 2 + (s.tkl || 0) * 0.3 + (s.dtd || 0) * 6, why: 'best defensive back' },
      { id: 'groza', n: 'Lou Groza Award', lg: 'C', pos: ['K'], score: (p, s) => (s.fgm || 0) * 3 - ((s.fga || 0) - (s.fgm || 0)) * 4 + (s.fgLng || 0) * 0.15 + (s.xpm || 0) * 0.3, why: 'best kicker' },
      { id: 'rayguy', n: 'Ray Guy Award', lg: 'C', pos: ['P'], elig: (p, s) => (s.punts || 0) >= 10, score: (p, s) => (s.punts ? s.puntyd / s.punts : 0) * 1.5 + (s.punts ? (s.puntnet || 0) / s.punts : 0) - 50, why: 'best punter (gross and net average)' },
    ];
  },
  // statline shown with a candidate
  line(p, s) {
    if (p.coach) return '';
    const f = (v) => (v || 0).toLocaleString();
    if (p.pos === 'QB') return `${f(s.pyd)} yds · ${f(s.ptd)} TD · ${f(s.int)} INT · ${(this.lgOfTeam(p) === 'C' ? this.F.eff(s).toFixed(1) + ' eff' : this.F.rate(s).toFixed(1) + ' rtg')}${s.ryd ? ' · ' + f(s.ryd) + ' rush' : ''}`;
    if (p.pos === 'HB') return `${f(s.ryd)} rush yds · ${f(s.rtd)} TD · ${this.F.ypc(s).toFixed(1)} ypc · ${f(s.recyd)} rec`;
    if (p.pos === 'WR' || p.pos === 'TE') return `${f(s.rec)} rec · ${f(s.recyd)} yds · ${f(s.rectd)} TD`;
    if (p.pos === 'K') return `${f(s.fgm)}/${f(s.fga)} FG · long ${f(s.fgLng)}`;
    if (p.pos === 'P') return `${f(s.punts)} punts · ${(s.punts ? s.puntyd / s.punts : 0).toFixed(1)} avg`;
    if (['OT', 'OG', 'C'].includes(p.pos)) return `${f(s.gp)} GP · OVR ${p.ovr}`;
    return `${f(s.tkl)} tkl · ${s.sck || 0} sck · ${f(s.tfl)} TFL · ${f(s.dint)} INT · ${f(s.pd)} PD`;
  },
  lgOfTeam(p) { const t = this.teamOf(p); return t ? t.id[0] : 'N'; },
  // season-end winners from the completed season (stored once per year/league)
  finalize(C) {
    if (!this.ready(C)) return []; const U_ = this.U, lg = this.lgOf(C), y = U_.lg.year;
    const done = U_.lg.finals.filter((f) => f.y === y && f.lg === lg); if (done.length) return done;
    const out = [];
    for (const a of this.awards(lg)) { const r = this.race(a, 1)[0]; if (!r) continue; const w = { y, lg, id: a.id, award: a.n, pid: r.p.id, name: r.p.fn + ' ' + r.p.ln, team: r.t.abbr, pos: r.p.pos, me: !!r.p.me, line: this.line(r.p, r.s) }; out.push(w); U_.lg.finals.push(w); if (!r.p.coach) (r.p.aw = r.p.aw || []).push(y + ' ' + a.n); }
    this.queueSave(); return out;
  },
};
LEAGUE.init();
