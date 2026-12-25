'use strict';
// =====================================================================
//  FRANCHISE CORE — one persistent football universe (college + NFL) with
//  persistent ids for players, teams, coaches, games, contracts and transactions.
// =====================================================================
const FR = {
  U: null,
  // ---------------- ids & helpers ----------------
  nid(pfx) { return pfx + (this.U.seq++).toString(36); },
  P(id) { return this.U.players[id]; },
  T(id) { return this.U.teams[id]; },
  Co(id) { return this.U.coaches[id]; },
  name(p) { return p ? p.fn + ' ' + p.ln : '—'; },
  short(p) { return p ? p.fn[0] + '. ' + p.ln : '—'; },
  lvl(t) { return t.id[0] === 'N' ? 'nfl' : 'college'; },
  userTeam() { return this.T(this.U.user.team); },
  isNFL() { return this.U.user.team && this.U.user.team[0] === 'N'; },
  cap(y) { return +(FRD.CAP0 * Math.pow(1 + FRD.CAPGROW, Math.max(0, (y || this.U.year) - FRD.CAPYEAR0))).toFixed(1); },
  gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },
  wpick(items, wf) { let t = 0; const ws = items.map((x) => { const w = Math.max(0, wf(x)); t += w; return w; }); let r = Math.random() * t; for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; } return items[items.length - 1]; },
  // ---------------- ratings ----------------
  ovr(p) {
    const W = FRD.W[p.pos]; let s = 0, t = 0;
    for (const k in W) { s += (p.r[k] != null ? p.r[k] : p.b) * W[k]; t += W[k]; }
    return Math.round(U.clamp(s / t + (p.oadj || 0), 30, 99)); // oadj keeps a real player's source OVR as the starting point
  },
  setOvr(p) { p.ovr = this.ovr(p); return p.ovr; },
  // full engine rating set (key attributes + derived base for the rest), with form/morale/injury effects
  engineR(p) {
    const role = FRD.ROLE[p.pos], R = aiRatings(p.b + 8, role);
    for (const k in p.r) R[k] = p.r[k];
    const f = (p.form || 0) + (p.mor != null ? (p.mor - 60) / 20 : 0);
    if (f) for (const k of ATTRS) R[k] = U.clamp(Math.round(R[k] + f), 25, 99);
    return R;
  },
  // ---------------- player generation ----------------
  genPlayer(o) {
    const pos = o.pos, W = FRD.W[pos], tgt = o.ovr, B = FRD.BODY[pos];
    const st = U.pick(FRD.STATES.flatMap(([s, w]) => Array(w).fill(s)));
    const p = {
      id: this.nid('p'), fn: U.pick(FRD.FIRST), ln: U.pick(FRD.LAST), pos, age: o.age || 21, yr: o.yr || 0, rs: !!o.rs, team: o.team || 'FA', num: 0,
      ht: Math.round(B[0] + this.gauss() * B[2]), wt: Math.round(B[1] + this.gauss() * B[3]), b: tgt - 8, r: {}, ovr: tgt,
      pot: 0, dev: o.dev || this.rollDev(o.stars), pers: this.rollTraits(), mor: 70, tr: 50, rp: 50, form: 0,
      st: {}, stp: {}, car: [], aw: [], ap: (Math.random() * 4294967295) >>> 0,
      home: st, city: U.pick((FRD.CITIES[st] || ['Springfield'])), hs: U.pick(FRD.HS_NAMES) + ' ' + U.pick(FRD.HS_SUFFIX), stars: o.stars || 0,
      inj: null, nil: 0, con: null, dr: null, xp: 0, hist: [],
    };
    // spread the target across key attributes (athletic ones vary more), then normalise to the target OVR
    for (const k in W) p.r[k] = U.clamp(Math.round(tgt + this.gauss() * (['SPD', 'ACC', 'AGI', 'STR', 'JMP'].includes(k) ? 5 : 4)), 30, 99);
    for (let i = 0; i < 3; i++) { const d = tgt - this.ovr(p); for (const k in W) p.r[k] = U.clamp(p.r[k] + d, 30, 99); }
    p.ovr = this.ovr(p);
    const potSpread = { X: 16, E: 11, N: 7, S: 4, L: 2 }[p.dev];
    p.pot = U.clamp(Math.round(p.ovr + (o.potAdd != null ? o.potAdd : potSpread * (0.6 + Math.random() * 0.8)) * (p.age <= 22 ? 1 : p.age <= 25 ? 0.5 : 0.15)), p.ovr, 99);
    if (o.name) { p.fn = o.name.split(' ')[0]; p.ln = o.name.split(' ').slice(1).join(' ') || p.ln; }
    return p;
  },
  rollDev(stars) { const r = Math.random() + (stars || 3) * 0.035; return r > 1.06 ? 'X' : r > 0.94 ? 'E' : r > 0.32 ? 'N' : r > 0.12 ? 'S' : 'L'; },
  rollTraits() { const a = U.pick(FRD.TRAITS); let b = U.pick(FRD.TRAITS); while (b === a) b = U.pick(FRD.TRAITS); return [a, b]; },
  add(p) { this.U.players[p.id] = p; if (p.team && this.U.teams[p.team]) this.U.teams[p.team].ros.push(p.id); return p; },
  move(p, team) {
    const old = this.U.teams[p.team]; if (old) { old.ros = old.ros.filter((x) => x !== p.id); this.dropDepth(old, p.id); }
    p.team = team; const t = this.U.teams[team]; if (t && !t.ros.includes(p.id)) t.ros.push(p.id);
    if (t) p.num = this.freeNum(t, p);
  },
  dropDepth(t, id) { if (!t.dc) return; for (const k in t.dc) t.dc[k] = t.dc[k].filter((x) => x !== id); },
  freeNum(t, p) {
    const used = new Set(t.ros.map((i) => this.P(i)).filter((q) => q && q !== p).map((q) => q.num));
    const pref = { QB: [1, 19], HB: [20, 39], WR: [1, 19], TE: [80, 89], OT: [60, 79], OG: [60, 79], C: [50, 79], DE: [90, 99], DT: [90, 99], LB: [40, 59], CB: [20, 39], S: [20, 49], K: [1, 19], P: [1, 19] }[p.pos];
    if (p.num && !used.has(p.num) && p.num >= pref[0] && p.num <= pref[1]) return p.num;
    for (let i = 0; i < 40; i++) { const n = U.randi(pref[0], pref[1]); if (!used.has(n)) return n; }
    for (let n = 0; n < 100; n++) if (!used.has(n)) return n; return 0;
  },
  roster(tid) { const t = this.T(tid); return t ? t.ros.map((i) => this.P(i)).filter(Boolean) : []; },
  // ---------------- depth chart ----------------
  // auto depth: best available (not injured / suspended) by OVR; user-set order is respected for the user's team
  depth(t) {
    const out = {}, R = this.roster(t.id), avail = (p) => !(p.inj && p.inj.w > 0) && !(p.sus > 0) && !p.port;
    const by = {}; for (const p of R) (by[p.pos] || (by[p.pos] = [])).push(p);   // v44: one pass over the roster (same order as filtering per position)
    for (const pos of FRD.POS) {
      let L = by[pos] || [];
      const manual = t.dc && t.dc[pos] ? t.dc[pos].map((i) => this.P(i)).filter((p) => p && p.team === t.id && p.pos === pos) : null;
      if (manual && manual.length) { const rest = L.filter((p) => !manual.includes(p)).sort((a, b) => b.ovr - a.ovr); L = manual.concat(rest); }
      else L.sort((a, b) => (b.ovr + (b.yr === 1 && t.id[0] === 'C' ? -2 : 0)) - (a.ovr + (a.yr === 1 && t.id[0] === 'C' ? -2 : 0)));
      const a = [], b = []; for (const p of L) (avail(p) ? a : b).push(p); out[pos] = a.concat(b);
    }
    return out;
  },
  starters(t, D0) { const D = D0 || this.depth(t), out = []; for (const pos in FRD.STARTERS) out.push(...D[pos].slice(0, FRD.STARTERS[pos])); return out; },
  // unit ratings used by the simulator and engine
  unitR(t, D0) {
    const D = D0 || this.depth(t), av = (pos, n, w) => { const L = D[pos].slice(0, n); if (!L.length) return 45; return L.reduce((a, p, i) => a + this.effOvr(p) * (w ? w[i] || 1 : 1), 0) / L.reduce((a, p, i) => a + (w ? w[i] || 1 : 1), 0); };
    const co = this.Co(t.hc), oc = this.Co(t.oc), dc = this.Co(t.dc_), cb = ((co ? co.ovr : 70) - 70) * 0.06;
    const u = {
      qb: av('QB', 1), rb: av('HB', 2, [3, 1]), wr: av('WR', 3, [1.3, 1, 0.8]), te: av('TE', 1), ol: (av('OT', 2) * 2 + av('OG', 2) * 2 + av('C', 1)) / 5,
      dl: (av('DE', 2) * 2 + av('DT', 2) * 2) / 4, lb: av('LB', 3), db: (av('CB', 2) * 2 + av('S', 2) * 1.5) / 3.5, k: av('K', 1), p: av('P', 1),
    };
    u.off = u.qb * 0.3 + u.ol * 0.22 + u.wr * 0.2 + u.rb * 0.14 + u.te * 0.08 + 6 * 0 + cb + (oc ? (oc.ovr - 70) * 0.05 : 0) + (t.chem != null ? (t.chem - 60) * 0.04 : 0);
    u.def = u.dl * 0.36 + u.lb * 0.28 + u.db * 0.36 + cb + (dc ? (dc.ovr - 70) * 0.05 : 0) + (t.chem != null ? (t.chem - 60) * 0.03 : 0);
    u.ovr = Math.round(u.off * 0.47 + u.def * 0.45 + (u.k + u.p) / 2 * 0.08);
    return u;
  },
  effOvr(p) { return p.ovr + (p.form || 0) + (p.mor != null ? (p.mor - 60) / 15 : 0) - (p.inj && p.inj.play ? 6 : 0); },
  // ---------------- universe creation ----------------
  newUniverse(o) {
    const yr = o.year || 2027;
    this.U = { v: 1, kind: 'franchise', seq: 1, year: yr, week: 0, phase: 'preseason', mode: o.mode, settings: Object.assign({ diff: 'All-American', qlen: 300, injuries: 1, cut: 'normal', recruit: 'manual', portal: 1, nil: 1, cap: 1, trades: 'normal', deadline: 9, autoDepth: 1 }, o.settings || {}),
      teams: {}, players: {}, coaches: {}, games: [], news: [], tx: [], inbox: [], recruits: [], draft: null, hist: { seasons: [], drafts: [], awards: [], coach: [], records: {}, retired: [], sb: [], cfp: [] }, user: {}, rel: {}, fans: {}, media: { rep: 50 } };
    const U_ = this.U;
    for (const c of COLLEGES) U_.teams['C' + c.abbr] = { id: 'C' + c.abbr, abbr: c.abbr, name: c.name, mascot: c.mascot, conf: c.conf, pr: c.p, c1: c.c1, c2: c.c2, ros: [], dc: {}, rec: { w: 0, l: 0, cw: 0, cl: 0 }, chem: 60, nil: Math.round(c.p * c.p * 0.55 * 10) / 10, cash: 0, rank: 99, hist: [], cap: [], fan: 60, scheme: [U.pick(FRD.OFF_SCHEMES), U.pick(FRD.DEF_SCHEMES)] };
    for (const t of NFL_TEAMS) U_.teams['N' + t.abbr] = { id: 'N' + t.abbr, abbr: t.abbr, name: t.city + ' ' + t.name, city: t.city, mascot: t.name, conf: t.conf, div: t.div, c1: t.c1, c2: t.c2, ros: [], dc: {}, rec: { w: 0, l: 0, t: 0, dw: 0, dl: 0 }, chem: 60, picks: [], hist: [], fan: 60, strat: U.pick(['contend', 'contend', 'balanced', 'rebuild']), scheme: [U.pick(FRD.OFF_SCHEMES), U.pick(FRD.DEF_SCHEMES)], owner: this.mkOwner(), gm: this.mkGM() };
    for (const t of Object.values(U_.teams)) this.staffTeam(t);
    for (const t of Object.values(U_.teams)) { if (t.id[0] === 'C') this.fillCollege(t); else this.fillNFL(t); }
    for (const t of Object.values(U_.teams)) if (t.id[0] === 'N') for (let y = yr; y < yr + 3; y++) for (let r = 1; r <= 7; r++) t.picks.push({ y, r, from: t.abbr });
    if (typeof REAL_POLL !== 'undefined' && yr === REAL_POLL.y + 1 && !o.noRealDraft) FRNFL.realDraft(REAL_POLL.y + 1);
    FRREC.newClass(yr + 1);
    return U_;
  },
  mkOwner() { return { n: U.pick(FRD.COACH_FIRST) + ' ' + U.pick(FRD.COACH_LAST), pat: U.randi(2, 5), goal: U.pick(['Win the Super Bowl', 'Make the playoffs', 'Develop young talent', 'Win the division']), money: U.randi(1, 5), rel: 55 }; },
  mkGM() { return { n: U.pick(FRD.COACH_FIRST) + ' ' + U.pick(FRD.COACH_LAST), phil: U.pick(['Build through the draft', 'Win-now veterans', 'Analytics & value', 'Quarterback first']), rel: 55 }; },
  mkCoach(role, lvl, base) {
    const c = { id: this.nid('c'), fn: U.pick(FRD.COACH_FIRST), ln: U.pick(FRD.COACH_LAST), role, age: U.randi(role === 'HC' ? 40 : 32, 66), ovr: U.clamp(Math.round(base + this.gauss() * 6), 50, 95),
      off: U.pick(FRD.OFF_SCHEMES), def: U.pick(FRD.DEF_SCHEMES), recr: U.randi(45, 95), devl: U.randi(45, 95), rep: 50, sal: 0, yrs: U.randi(1, 5), team: null, w: 0, l: 0, hist: [], ap: (Math.random() * 4294967295) >>> 0, sec: 60 };
    c.rep = U.clamp(Math.round(c.ovr * 0.8 + U.randi(-6, 6)), 30, 99);
    c.sal = lvl === 'nfl' ? (role === 'HC' ? U.rand(6, 16) : U.rand(1.2, 5)) : (role === 'HC' ? U.rand(1.5, 11) : U.rand(0.4, 2.5));
    c.sal = +c.sal.toFixed(1);
    this.U.coaches[c.id] = c; return c;
  },
  staffTeam(t) {
    const nfl = t.id[0] === 'N', base = nfl ? 74 : 56 + t.pr * 4;
    for (const [k, role] of [['hc', 'HC'], ['oc', 'OC'], ['dc_', 'DC'], ['stc', 'ST'], ['rc', 'RC']]) {
      if (nfl && k === 'rc') continue;
      const c = this.mkCoach(role, nfl ? 'nfl' : 'college', base - (role === 'HC' ? 0 : 3)); c.team = t.id; t[k] = c.id;
      const rc = role === 'HC' && !nfl && typeof REAL_CFB !== 'undefined' && REAL_CFB[t.abbr] && REAL_CFB[t.abbr].coach; if (rc) { c.fn = rc.split(' ')[0]; c.ln = rc.split(' ').slice(1).join(' '); c.real = 1; c.ap = APPEAR.hash(rc); }
      c.hist.push({ y: this.U.year, team: t.abbr, role, w: 0, l: 0 });
    }
  },
  collegeLevel(t) { return [0, 61, 65, 69, 73, 77, 81][t.pr]; },
  // real roster (Ourlads) → players; ratings estimated from class, starter status and program level
  realPos(pos, ht, wt) {
    const p0 = pos.split('/')[0], p = p0.split('-')[0];
    const dc = { LT: 'OT', RT: 'OT', LG: 'OG', RG: 'OG', LDE: 'DE', RDE: 'DE', LEO: 'DE', RUSH: 'DE', JACK: 'DE', BUCK: 'DE', STUD: 'DE', EDGE: 'DE', LOLB: 'DE', ROLB: 'DE', LDT: 'DT', RDT: 'DT', WLB: 'LB', SLB: 'LB', MAC: 'LB', MACK: 'LB', ROVER: 'LB', STAR: 'S', CASH: 'S', BS: 'S', LCB: 'CB', RCB: 'CB', FCB: 'CB', BCB: 'CB', NB: 'CB' }[p];
    if (dc) return dc;
    return { QB: 'QB', RB: 'HB', FB: 'HB', WR: 'WR', TE: 'TE', OT: 'OT', OG: 'OG', OL: wt >= 315 ? 'OT' : 'OG', C: 'C', DE: 'DE', OLB: wt >= 238 ? 'DE' : 'LB', DT: 'DT', NT: 'DT', DL: wt >= 285 ? 'DT' : 'DE', LB: 'LB', ILB: 'LB', MLB: 'LB', CB: 'CB', S: 'S', SS: 'S', FS: 'S', DB: ht >= 72 ? 'S' : 'CB', PK: 'K', PT: 'P', K: 'K', P: 'P', ATH: 'WR' }[p] || null;
  },
  // team strength: real AP rank where we have it, else program level
  realBase(t) {
    const P = typeof REAL_POLL !== 'undefined' && REAL_POLL.poll.find((x) => x[1] === t.abbr);
    return P ? Math.max(this.collegeLevel(t), 84 - (P[0] - 1) * 0.3) : this.collegeLevel(t) + 2;
  },
  fillReal(t, R) {
    const base = this.realBase(t), st = new Set(R.st || []), HE = typeof REAL_POLL !== 'undefined' ? REAL_POLL.heisman : [];
    for (const row of R.rows) {
      const [num, nm, pos0, cls, ht, wt] = row.split('|'); const H = +ht, W = +wt || 220;
      const hin = Math.floor(H / 1000) * 12 + Math.floor((H % 1000) / 10), pos = this.realPos(pos0, hin, W); if (!pos) continue;
      const c = cls.replace('RS ', '').split('/')[0], yr = { FR: 1, SO: 2, JR: 3, SR: 4, GR: 4 }[c] || 2, rs = cls.startsWith('RS') || c === 'GR', tr = cls.includes('TR');
      const [last, first] = nm.split(',').map((x) => x.trim()), starter = st.has(nm.trim());
      const hi = HE.findIndex((h) => h[0] === t.abbr && h[1] === nm.trim());
      const ovr = hi >= 0 ? [97, 94, 93, 92][hi] : U.clamp(Math.round(base + (yr - 2.5) * 2.2 + (rs ? 1 : 0) + (tr ? 1 : 0) + (starter ? 3 : -6) + this.gauss() * 2.5), 48, 91);
      const p = this.genPlayer({ pos, ovr, age: 17 + yr + (rs ? 1 : 0), yr, rs, team: t.id, stars: U.clamp(Math.round((ovr - 50) / 9 + Math.random() * 0.6), 2, 5) });
      p.fn = first || p.fn; p.ln = last; p.num = +num; if (H > 0) { p.ht = hin; p.wt = W; } p.real = 1; if (hi >= 0) p.heis26 = 1; if (tr) p.transfers = [{ y: this.U.year - 1, from: '?', to: t.abbr }];
      p.ap = APPEAR.hash(first + ' ' + last + t.abbr); this.add(p); p.nil = this.nilVal(p, t);
      if (starter) t.dc[pos] = (t.dc[pos] || []).concat([p.id]);
    }
    if (R.dc) this.topup(t, base);
    for (const k in t.dc) t.dc[k].sort((a, b) => this.P(b).ovr - this.P(a).ovr);
    t.real = { src: R.src, date: R.date, stadium: R.stadium, cap: R.cap }; t.rmax = R.dc ? 0 : 90;
    if (R.coach) t.realCoach = R.coach;
  },
  // generated depth behind a real two-deep (and refill after seniors leave)
  topup(t, base) {
    for (const pos in FRD.CROSTER) {
      const have = FR.roster(t.id).filter((p) => p.pos === pos).length;
      for (let i = have; i < FRD.CROSTER[pos]; i++) { const yr = U.randi(1, 4), p = this.genPlayer({ pos, ovr: U.clamp(Math.round(base - 8 + (yr - 2.5) * 3 + this.gauss() * 4), 45, 84), age: 17 + yr, yr, rs: false, team: t.id, stars: U.randi(2, 4) }); p.num = this.freeNum(t, p); this.add(p); p.nil = this.nilVal(p, t); }
    }
  },

  fillCollege(t) {
    if (typeof REAL_CFB !== 'undefined' && REAL_CFB[t.abbr]) return this.fillReal(t, REAL_CFB[t.abbr]);
    const base = this.collegeLevel(t);
    for (const pos in FRD.CROSTER) for (let i = 0; i < FRD.CROSTER[pos]; i++) {
      const yr = U.randi(1, 4), rs = yr >= 2 && Math.random() < 0.3, starterBoost = i < (FRD.STARTERS[pos] || 1) ? 3 : -3;
      const ovr = U.clamp(Math.round(base + (yr - 2.5) * 3.2 + starterBoost + this.gauss() * 4), 45, 94);
      const stars = U.clamp(Math.round((ovr - 50) / 9 + Math.random()), 2, 5);
      const p = this.genPlayer({ pos, ovr, age: 17 + yr + (rs ? 1 : 0), yr, rs, team: t.id, stars });
      p.num = this.freeNum(t, p); this.add(p); p.nil = this.nilVal(p, t);
    }
  },
  backfillCollege(p, t) { const out = []; for (let y = 1; y < p.yr; y++) out.push({ y: this.U.year - (p.yr - y), t: t.abbr, l: 'C', gp: 0, s: {} }); return out; },
  // NFL rosters: every Madden 26 player on that team (real names, sizes, OVR and attributes);
  // positions Madden lists too few players at are topped up with generated depth. Ages, contracts,
  // draft history and development traits are not in the source and are generated (flagged p.est).
  fillNFL(t) {
    const M = typeof NFLDB !== 'undefined' && NFLDB.ok() ? NFLDB.players(t.abbr) : [];
    const mk = (pos, ovr, age, o) => {
      const p = this.genPlayer({ pos, ovr, age, team: t.id, stars: U.randi(2, 5), name: o ? o.n : null });
      if (o) {
        p.r = Object.assign({}, o.R); p.oadj = 0; p.oadj = o.ovr - this.ovr(p); p.ovr = o.ovr; p.mOvr = o.ovr; p.real = 1; p.src = 'M26';
        p.num = o.num; p.numEst = o.numAssigned; if (o.ht) p.ht = o.ht; if (o.wt) p.wt = o.wt; p.mpos = o.mp; p.est = ['age', 'dev', 'pot', 'contract', 'college', 'draft'];
        p.pot = U.clamp(Math.max(p.ovr, p.pot), p.ovr, 99);
      } else p.num = this.freeNum(t, p);
      this.add(p);
      const exp = U.clamp(age - 22, 0, 15); p.exp = exp;
      const col = U.pick(COLLEGES.filter((c) => c.p >= 3)); p.col = col.abbr;
      const rd = ovr >= 86 ? U.randi(1, 2) : ovr >= 78 ? U.randi(1, 4) : U.randi(3, 8); p.dr = rd > 7 ? { y: this.U.year - exp, udfa: 1, team: t.abbr } : { y: this.U.year - exp, rd, pk: (rd - 1) * 32 + U.randi(1, 32), team: t.abbr };
      for (let y = 0; y < Math.min(4, exp + 4); y++) p.car.push({ y: this.U.year - exp - 4 + y, t: col.abbr, l: 'C', gp: 12, s: {} });
      p.con = FRCAP.newContract(p, FRCAP.value(p) * U.rand(0.85, 1.1), U.randi(1, 4), this.U.year);
      return p;
    };
    for (const o of M) if (FRD.W[o.pos]) mk(o.pos, o.ovr, U.clamp(Math.round(26 + this.gauss() * 3 + (o.ovr >= 80 ? 1 : -1)), 21, 37), o);
    for (const pos in FRD.NROSTER) {
      const have = FR.roster(t.id).filter((p) => p.pos === pos).length, gen = M.length ? Math.max(0, Math.min(FRD.NROSTER[pos], 2) - have) : FRD.NROSTER[pos] - have;
      for (let i = 0; i < gen; i++) { const starter = !M.length && i < (FRD.STARTERS[pos] || 1); mk(pos, U.clamp(Math.round((starter ? 78 : 64) + this.gauss() * 5), 50, 90), U.clamp(Math.round(25 + this.gauss() * 3), 21, 35), null); }
    }
  },
  nilVal(p, t) { const tier = FRD.NIL_TIERS.find(([o]) => p.ovr >= o); return +((tier ? tier[1] : 0.03) * (['QB', 'WR', 'HB'].includes(p.pos) ? 1.4 : 1) * (0.7 + (t ? t.pr : 3) * 0.1)).toFixed(2); },
  // ---------------- news / transactions ----------------
  news(h, b, o = {}) { const n = { id: this.nid('n'), y: this.U.year, w: this.U.week, h, b: b || '', k: o.k || 'league', t: o.t || null, img: o.img || null }; this.U.news.unshift(n); if (this.U.news.length > 220) this.U.news.length = 220; return n; },
  tx(kind, d) { const x = Object.assign({ id: this.nid('x'), y: this.U.year, w: this.U.week, kind }, d); this.U.tx.unshift(x); if (this.U.tx.length > 400) this.U.tx.length = 400; return x; },
  // ---------------- stats ----------------
  addStat(p, k, v, post) { if (!p || !v) return; const o = post ? p.stp : p.st; o[k] = (o[k] || 0) + v; if (k.endsWith('Lng')) o[k] = Math.max(o[k] - v, v); },
  maxStat(p, k, v, post) { if (!p) return; const o = post ? p.stp : p.st; o[k] = Math.max(o[k] || 0, v); },
  // close the season: move season stats into the career log (keeps college + NFL in one timeline)
  archiveSeason() {
    for (const p of Object.values(this.U.players)) {
      if (!p.st.gp && !(p.stp && p.stp.gp)) { p.st = {}; p.stp = {}; continue; }
      const t = this.T(p.team);
      p.car.push({ y: this.U.year, t: t ? t.abbr : p.team, l: t ? (t.id[0] === 'N' ? 'N' : 'C') : '-', gp: (p.st.gp || 0), s: p.st, po: p.stp && p.stp.gp ? p.stp : undefined, ovr: p.ovr });
      p.st = {}; p.stp = {};
    }
  },
  careerTotals(p, lvl) { const T = {}; for (const c of p.car) { if (lvl && c.l !== lvl) continue; for (const k in c.s) if (!k.endsWith('Lng')) T[k] = (T[k] || 0) + c.s[k]; else T[k] = Math.max(T[k] || 0, c.s[k]); T.gp = (T.gp || 0) + 0; } return T; },
  statLine(pos, s) {
    if (!s) return ''; const f = (n) => (n || 0).toLocaleString();
    if (pos === 'QB') return `${f(s.cmp)}/${f(s.att)} · ${f(s.pyd)} yds · ${f(s.ptd)} TD · ${f(s.int)} INT` + (s.ryd ? ` · ${f(s.ryd)} rush` : '');
    if (pos === 'HB') return `${f(s.car)} car · ${f(s.ryd)} yds · ${f(s.rtd)} TD · ${f(s.rec)} rec · ${f(s.recyd)} yds`;
    if (pos === 'WR' || pos === 'TE') return `${f(s.rec)} rec · ${f(s.recyd)} yds · ${f(s.rectd)} TD`;
    if (['DE', 'DT', 'LB', 'CB', 'S'].includes(pos)) return `${f(s.tkl)} tkl · ${(s.sck || 0).toFixed ? (s.sck || 0) : 0} sck · ${f(s.tfl)} TFL · ${f(s.dint)} INT · ${f(s.pd)} PD`;
    if (pos === 'K') return `${f(s.fgm)}/${f(s.fga)} FG · ${f(s.xpm)}/${f(s.xpa)} XP`;
    if (pos === 'P') return `${f(s.punts)} punts · ${s.punts ? (s.puntyd / s.punts).toFixed(1) : 0} avg`;
    return s.gp ? s.gp + ' GP' : '';
  },
  rating(s) { if (!s || !s.att) return 0; const a = U.clamp((s.cmp / s.att - 0.3) * 5, 0, 2.375), b = U.clamp((s.pyd / s.att - 3) * 0.25, 0, 2.375), c = U.clamp(s.ptd / s.att * 20, 0, 2.375), d = U.clamp(2.375 - s.int / s.att * 25, 0, 2.375); return +((a + b + c + d) / 6 * 100).toFixed(1); },
  // ---------------- save / load (gzip, so decades of history fit) ----------------
  // drop empty / default fields so decades of history fit in one cloud save; hydrate() restores them
  slim(k, v) { if (v === null || v === false || v === '' ) return undefined; if (Array.isArray(v) && !v.length) return undefined; if (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length && k !== 'r') return undefined; return v; },
  hydrate(U_) {
    for (const p of Object.values(U_.players)) { p.st = p.st || {}; p.stp = p.stp || {}; p.car = p.car || []; p.aw = p.aw || []; p.r = p.r || {}; p.pers = p.pers || ['Quiet', 'Coachable']; if (p.b == null) p.b = p.ovr - 8; if (p.mor == null) p.mor = 70; if (p.tr == null) p.tr = 50; if (p.rp == null) p.rp = 50; if (p.form == null) p.form = 0; if (p.yr == null) p.yr = 0; if (p.age == null) p.age = 22; if (p.num == null) p.num = 0; for (const c of p.car) c.s = c.s || {}; }
    for (const t of Object.values(U_.teams)) { t.ros = t.ros || []; t.dc = t.dc || {}; t.hist = t.hist || []; t.rec = t.rec || { w: 0, l: 0 }; t.ts = t.ts || {}; if (t.id[0] === 'N') t.picks = t.picks || []; }
    for (const c of Object.values(U_.coaches)) { c.hist = c.hist || []; if (c.w == null) c.w = 0; if (c.l == null) c.l = 0; }
    for (const k of ['games', 'news', 'tx', 'inbox', 'recruits']) U_[k] = U_[k] || [];
    U_.hist = Object.assign({ seasons: [], drafts: [], awards: [], coach: [], records: {}, retired: [] }, U_.hist || {}); U_.user = U_.user || {}; U_.media = U_.media || { rep: 50 };
    return U_;
  },
  async pack(U_) { const json = JSON.stringify(U_ || this.U, (k, v) => this.slim(k, v)); if (typeof CompressionStream === 'undefined') return json; const cs = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip')); const buf = new Uint8Array(await new Response(cs).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return 'gz:' + btoa(s); },
  async unpack(str) { if (!str.startsWith('gz:')) return this.hydrate(JSON.parse(str)); const bin = atob(str.slice(3)), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); const ds = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')); return this.hydrate(JSON.parse(await new Response(ds).text())); },
};
