'use strict';
// =====================================================================
//  LEAGUE ENGINE — calendars, schedules, standings, rankings, playoffs, injuries,
//  awards, progression, retirement, records and the offseason pipeline that connects
//  college and the NFL (declarations → combine → draft → UDFA → rosters).
// =====================================================================
const FRL = {
  // college: wk1-12 regular, 13 conf title games, 14 CFP R1, 15 QF + bowls, 16 SF, 17 title
  // NFL:     wk1-18 regular (1 bye), 19 Wild Card, 20 Divisional, 21 Conference, 22 Super Bowl
  LAST_WEEK: 22,
  P4: ['SEC', 'B1G', 'B12', 'ACC'],
  // ---------------- schedules ----------------
  schedule() {
    const U_ = FR.U; U_.games = U_.games.filter((g) => g.y !== U_.year);
    this.collegeSchedule(); this.nflSchedule();
  },
  mkGame(w, h, a, o = {}) { const g = Object.assign({ id: FR.nid('g'), y: FR.U.year, w, h, a, hs: null, as: null, done: false }, o); FR.U.games.push(g); return g; },
  collegeSchedule() {
    const T = Object.values(FR.U.teams).filter((t) => t.id[0] === 'C'), played = new Set(), key = (a, b) => a < b ? a + b : b + a;
    for (let w = 1; w <= 12; w++) {
      let best = null;
      for (let tries = 0; tries < 40 && !best; tries++) {
        const pool = U.shuffle ? U.shuffle(T.slice()) : T.slice().sort(() => Math.random() - 0.5), pairs = [], used = new Set();
        const conf = w >= 4;
        for (const t of pool) {
          if (used.has(t.id)) continue;
          let cand = pool.filter((o) => o !== t && !used.has(o.id) && !played.has(key(t.id, o.id)));
          if (w === 12) { const r = cand.find((o) => isRival(t.abbr, o.abbr)); if (r) cand = [r]; }
          let pick = conf ? cand.find((o) => o.conf === t.conf && !['IND', 'FCS', 'G5'].includes(t.conf)) || cand.find((o) => o.conf === t.conf) : null;
          if (!pick) { const near = cand.filter((o) => Math.abs(o.pr - t.pr) <= 2); pick = near[0] || cand[0]; }
          if (!pick) break;
          used.add(t.id); used.add(pick.id); pairs.push([t, pick]);
        }
        if (used.size === T.length) best = pairs;
      }
      if (!best) best = [];
      for (const [a, b] of best) { played.add(key(a.id, b.id)); const home = Math.random() < 0.5 ? a : b; this.mkGame(w, home.id, (home === a ? b : a).id, { lg: 'C', conf: a.conf === b.conf && !['IND'].includes(a.conf), rival: isRival(a.abbr, b.abbr) }); }
    }
  },
  nflSchedule() {
    const T = Object.values(FR.U.teams).filter((t) => t.id[0] === 'N'), cnt = {}, key = (a, b) => a < b ? a + b : b + a;
    const bye = {}; T.slice().sort(() => Math.random() - 0.5).forEach((t, i) => { bye[t.id] = 5 + (i % 10); });
    const div = (a, b) => a.conf === b.conf && a.div === b.div;
    for (let w = 1; w <= 18; w++) {
      const avail = T.filter((t) => bye[t.id] !== w);
      let best = null;
      for (let tries = 0; tries < 60 && !best; tries++) {
        const pool = avail.slice().sort(() => Math.random() - 0.5), used = new Set(), pairs = [];
        for (const t of pool) {
          if (used.has(t.id)) continue;
          const open = pool.filter((o) => o !== t && !used.has(o.id));
          const score = (o) => { const n = cnt[key(t.id, o.id)] || 0; if (div(t, o)) return n >= 2 ? -99 : (w >= 9 ? 6 : 3) - n * 2 + Math.random(); return n >= 1 ? -50 : (t.conf === o.conf ? 1.2 : 0.8) + Math.random(); };
          open.sort((a, b) => score(b) - score(a)); const o = open[0]; if (!o) break;
          used.add(t.id); used.add(o.id); pairs.push([t, o]);
        }
        if (used.size === avail.length) best = pairs;
      }
      for (const [a, b] of best || []) { const k = key(a.id, b.id); cnt[k] = (cnt[k] || 0) + 1; const home = Math.random() < 0.5 ? a : b; this.mkGame(w, home.id, (home === a ? b : a).id, { lg: 'N', div: div(a, b) }); }
    }
  },
  gamesOf(tid, y) { return FR.U.games.filter((g) => g.y === (y || FR.U.year) && (g.h === tid || g.a === tid)).sort((a, b) => a.w - b.w); },
  userGame() { const u = FR.U.user.team; return FR.U.games.find((g) => g.y === FR.U.year && g.w === FR.U.week && !g.done && (g.h === u || g.a === u)); },
  // ---------------- playing a week ----------------
  // play every unplayed game this week except the user's (unless simUser)
  playWeek(simUser) {
    const U_ = FR.U, gs = U_.games.filter((g) => g.y === U_.year && g.w === U_.week && !g.done);
    for (const g of gs) { const mine = g.h === U_.user.team || g.a === U_.user.team; if (mine && !simUser) continue; this.simGame(g); }
  },
  simGame(g) { const G = FRSIM.newGame(FR.T(g.h), FR.T(g.a), { post: !!g.post, neutral: !!g.neutral }); FRSIM.run(G); this.finish(g, G); return G; },
  // record a finished game (simulated or played) into standings, stats, injuries, news
  finish(g, G) {
    FRSIM.finalize(G); g.done = true; g.hs = G.H.sc; g.as = G.A.sc; g.pog = G.pog; g.ot = G.ot;
    g.box = { h: G.H.ts, a: G.A.ts }; g.drv = G.drives.length;
    const mine = g.h === FR.U.user.team || g.a === FR.U.user.team;
    if (mine) { g.log = G.log.slice(-60); g.pbox = {}; for (const S of [G.H, G.A]) for (const id of S.used) { const p = FR.P(id); if (p) { const b = FRSIM.box(G, p); if (Object.keys(b).length > 1) g.pbox[id] = b; } } }
    const H = FR.T(g.h), A = FR.T(g.a), hw = g.hs > g.as, tie = g.hs === g.as;
    if (!g.post) {
      const rec = (t, w, l) => { if (tie) t.rec.t = (t.rec.t || 0) + 1; else if (w) t.rec.w++; else t.rec.l++; };
      rec(H, hw, !hw); rec(A, !hw && !tie, hw);
      if (g.conf && !tie) { if (hw) { H.rec.cw++; A.rec.cl++; } else { A.rec.cw++; H.rec.cl++; } }
      if (g.div && !tie) { if (hw) { H.rec.dw++; A.rec.dl++; } else { A.rec.dw++; H.rec.dl++; } }
      for (const [t, f, a] of [[H, g.hs, g.as], [A, g.as, g.hs]]) { t.rec.pf = (t.rec.pf || 0) + f; t.rec.pa = (t.rec.pa || 0) + a; }
    }
    for (const [t, ts] of [[H, G.H.ts], [A, G.A.ts]]) { t.ts = t.ts || {}; for (const k in ts) t.ts[k] = (t.ts[k] || 0) + ts[k]; t.ts.g = (t.ts.g || 0) + 1; }
    this.injuries(G); if (FRPEOPLE.afterGame) FRPEOPLE.afterGame(g, G);
    const W = hw ? H : A, L = hw ? A : H, ws = Math.max(g.hs, g.as), ls = Math.min(g.hs, g.as);
    if (mine || (g.post && ['CFP Championship', 'Super Bowl', 'CFP Semifinal', 'AFC Championship', 'NFC Championship'].includes(g.name)) || (H.rank <= 10 && A.rank <= 10) || g.rival) {
      const pog = FR.P(g.pog), pb = pog ? FRSIM.box(G, pog) : null;
      FR.news(`${W.name} ${ws}, ${L.name} ${ls}${g.name ? ' · ' + g.name : ''}`, `${pog ? FR.name(pog) + ' (' + pog.pos + ', ' + FR.T(pog.team).abbr + ') was the player of the game' + (pb ? ' — ' + FR.statLine(pog.pos, pb) : '') + '.' : ''}${g.ot ? ' Decided in overtime.' : ''}`, { k: 'game', t: mine ? FR.U.user.team : null });
    }
    return g;
  },
  // injuries from contact: ~1.1 per team per game, scaled by the setting; most are short
  injuries(G) {
    const f = FR.U.settings.injuries; if (!f) return;
    for (const S of [G.H, G.A]) {
      const n = (Math.random() < 0.65 ? 1 : 0) + (Math.random() < 0.35 ? 1 : 0); for (let i = 0; i < Math.round(n * f); i++) {
        const ids = [...S.used].filter((id) => { const p = FR.P(id); return p && !['K', 'P'].includes(p.pos) && !(p.inj && p.inj.w > 0); }); if (!ids.length) continue;
        const p = FR.P(U.pick(ids)), I = FR.wpick(FRD.INJURIES, (x) => x[1] > 20 ? 1 : x[1] > 5 ? 4 : 18);
        const w = U.randi(I[1], I[2]); p.inj = { t: I[0], w, tot: w, y: FR.U.year }; p.injHist = (p.injHist || 0) + 1;
        if (p.team === FR.U.user.team) FR.news(`${FR.name(p)} injured: ${I[0]}`, `Expected out ${w} week${w === 1 ? '' : 's'}.`, { k: 'injury', t: p.team });
        if (w >= 20) { for (const k of Object.keys(p.r)) if (['SPD', 'ACC', 'AGI'].includes(k)) p.r[k] = Math.max(30, p.r[k] - U.randi(1, 4)); FR.setOvr(p); }
      }
    }
  },
  heal() { for (const p of Object.values(FR.U.players)) { if (p.inj && p.inj.w > 0) { p.inj.w--; if (p.inj.w <= 0) p.inj = null; } if (p.sus > 0) p.sus--; if (p.form) p.form = Math.round(p.form * 0.6); } },
  // ---------------- standings & rankings ----------------
  pct(t) { const g = t.rec.w + t.rec.l + (t.rec.t || 0); return g ? (t.rec.w + (t.rec.t || 0) / 2) / g : 0; },
  confStandings(conf) { return Object.values(FR.U.teams).filter((t) => t.id[0] === 'C' && t.conf === conf).sort((a, b) => (b.rec.cw - b.rec.cl) - (a.rec.cw - a.rec.cl) || this.pct(b) - this.pct(a) || a.rank - b.rank); },
  divStandings(conf, div) { return Object.values(FR.U.teams).filter((t) => t.id[0] === 'N' && t.conf === conf && t.div === div).sort((a, b) => this.pct(b) - this.pct(a) || (b.rec.dw - b.rec.dl) - (a.rec.dw - a.rec.dl) || ((b.rec.pf || 0) - (b.rec.pa || 0)) - ((a.rec.pf || 0) - (a.rec.pa || 0))); },
  // AP-style poll: results, strength of schedule, margin and roster quality, with week-to-week inertia
  poll() {
    const T = Object.values(FR.U.teams).filter((t) => t.id[0] === 'C'), prev = {};
    for (const t of T) prev[t.id] = t.rank || 99;
    for (const t of T) {
      const gs = this.gamesOf(t.id).filter((g) => g.done); let sos = 0, marg = 0, qw = 0;
      for (const g of gs) { const o = FR.T(g.h === t.id ? g.a : g.h), my = g.h === t.id ? g.hs : g.as, th = g.h === t.id ? g.as : g.hs; sos += this.pct(o) + o.pr * 0.05; marg += U.clamp(my - th, -24, 24); if (my > th && o.rank <= 25) qw++; }
      const u = t._u || (t._u = FR.unitR(t));
      t._ps = t.rec.w * 9 - t.rec.l * 13 + sos * 3 + marg * 0.05 + qw * 4 + u.ovr * 0.55 + t.pr * 2 + (FR.U.week <= 1 ? u.ovr * 0.8 + t.pr * 5 : 0) + (prev[t.id] <= 25 ? (26 - prev[t.id]) * 0.9 : 0) + (t.conf === 'FCS' ? -40 : t.conf === 'G5' ? -8 : 0);
    }
    T.sort((a, b) => b._ps - a._ps).forEach((t, i) => { t.prevRank = t.rank; t.rank = i + 1; });
    for (const t of T) delete t._u;
  },
  // ---------------- postseason ----------------
  confChamps() {
    const U_ = FR.U;
    for (const c of this.P4) { const L = this.confStandings(c); if (L.length < 2) continue; this.mkGame(13, L[0].id, L[1].id, { lg: 'C', post: true, neutral: true, name: CONF_NAMES[c] + ' Championship', cc: c }); }
  },
  cfpSeeds() {
    const T = Object.values(FR.U.teams).filter((t) => t.id[0] === 'C').sort((a, b) => a.rank - b.rank);
    const champs = this.P4.map((c) => { const g = FR.U.games.find((x) => x.y === FR.U.year && x.cc === c && x.done); return g ? (g.hs > g.as ? g.h : g.a) : null; }).filter(Boolean).map((id) => FR.T(id));
    const g5 = T.find((t) => ['G5', 'IND'].includes(t.conf) && !champs.includes(t)); if (g5 && g5.conf === 'G5') champs.push(g5);
    const autos = champs.sort((a, b) => a.rank - b.rank).slice(0, 5);
    const field = autos.slice(); for (const t of T) { if (field.length >= 12) break; if (!field.includes(t) && t.conf !== 'FCS') field.push(t); }
    return field.sort((a, b) => a.rank - b.rank);
  },
  cfpRound1() {
    const S = this.cfpSeeds(); FR.U.cfp = { seeds: S.map((t) => t.id) };
    FR.news('College Football Playoff field set', S.map((t, i) => (i + 1) + '. ' + t.name).join(' · '), { k: 'league' });
    [[4, 11], [5, 10], [6, 9], [7, 8]].forEach(([a, b]) => this.mkGame(14, S[a].id, S[b].id, { lg: 'C', post: true, name: 'CFP First Round', cfp: 1, seeds: [a + 1, b + 1] }));
    // bowls for the rest with 6+ wins
    const bowl = Object.values(FR.U.teams).filter((t) => t.id[0] === 'C' && !S.includes(t) && t.rec.w >= 6 && t.conf !== 'FCS').sort((a, b) => a.rank - b.rank);
    for (let i = 0; i + 1 < bowl.length && i / 2 < BOWLS.length; i += 2) this.mkGame(15, bowl[i].id, bowl[i + 1].id, { lg: 'C', post: true, neutral: true, name: BOWLS[i / 2], bowl: 1 });
  },
  winner(g) { return g.hs > g.as ? g.h : g.a; },
  cfpNext(w) {
    const U_ = FR.U, S = U_.cfp.seeds;
    if (w === 15) { const r1 = U_.games.filter((g) => g.y === U_.year && g.cfp === 1); const W = r1.map((g) => this.winner(g)); [[0, 3], [1, 2], [2, 1], [3, 0]].forEach(([top, i], k) => this.mkGame(15, S[top], W[i], { lg: 'C', post: true, neutral: true, name: CFP_QF[k] + ' (CFP Quarterfinal)', cfp: 2 })); }
    if (w === 16) { const q = U_.games.filter((g) => g.y === U_.year && g.cfp === 2).map((g) => this.winner(g)); this.mkGame(16, q[0], q[3], { lg: 'C', post: true, neutral: true, name: CFP_SF[0] + ' (CFP Semifinal)', cfp: 3 }); this.mkGame(16, q[1], q[2], { lg: 'C', post: true, neutral: true, name: CFP_SF[1] + ' (CFP Semifinal)', cfp: 3 }); }
    if (w === 17) { const s = U_.games.filter((g) => g.y === U_.year && g.cfp === 3).map((g) => this.winner(g)); this.mkGame(17, s[0], s[1], { lg: 'C', post: true, neutral: true, name: 'CFP Championship', cfp: 4 }); }
  },
  nflSeeds(conf) {
    const divs = ['East', 'North', 'South', 'West'], champs = divs.map((d) => this.divStandings(conf, d)[0]);
    const rest = Object.values(FR.U.teams).filter((t) => t.id[0] === 'N' && t.conf === conf && !champs.includes(t)).sort((a, b) => this.pct(b) - this.pct(a) || ((b.rec.pf || 0) - (b.rec.pa || 0)) - ((a.rec.pf || 0) - (a.rec.pa || 0)));
    return champs.sort((a, b) => this.pct(b) - this.pct(a)).concat(rest.slice(0, 3));
  },
  nflNext(w) {
    const U_ = FR.U;
    if (w === 19) { U_.nflp = {}; for (const c of ['AFC', 'NFC']) { const S = this.nflSeeds(c); U_.nflp[c] = S.map((t) => t.id); [[1, 6], [2, 5], [3, 4]].forEach(([a, b]) => this.mkGame(19, S[a].id, S[b].id, { lg: 'N', post: true, name: c + ' Wild Card', nflp: 1, conf: c })); } FR.news('NFL playoff field set', ['AFC', 'NFC'].map((c) => c + ': ' + U_.nflp[c].map((id, i) => (i + 1) + '. ' + FR.T(id).abbr).join(', ')).join(' · ')); }
    if (w === 20 || w === 21) for (const c of ['AFC', 'NFC']) {
      const seeds = U_.nflp[c], alive = [seeds[0]].concat(U_.games.filter((g) => g.y === U_.year && g.nflp === w - 19 && g.conf === c).map((g) => this.winner(g)));
      const L = (w === 20 ? alive : U_.games.filter((g) => g.y === U_.year && g.nflp === 2 && g.conf === c).map((g) => this.winner(g))).sort((a, b) => seeds.indexOf(a) - seeds.indexOf(b));
      if (w === 20) { this.mkGame(20, L[0], L[3], { lg: 'N', post: true, name: c + ' Divisional', nflp: 2, conf: c }); this.mkGame(20, L[1], L[2], { lg: 'N', post: true, name: c + ' Divisional', nflp: 2, conf: c }); }
      else this.mkGame(21, L[0], L[1], { lg: 'N', post: true, name: c + ' Championship', nflp: 3, conf: c });
    }
    if (w === 22) { const c = U_.games.filter((g) => g.y === U_.year && g.nflp === 3).map((g) => this.winner(g)); this.mkGame(22, c[0], c[1], { lg: 'N', post: true, neutral: true, name: 'Super Bowl', nflp: 4 }); }
  },
  // build next week's postseason games once a round completes
  setupWeek(w) {
    if (w === 13) { this.poll(); this.confChamps(); }
    if (w === 14) { this.poll(); this.cfpRound1(); }
    if (w >= 15 && w <= 17) this.cfpNext(w);
    if (w >= 19 && w <= 22) this.nflNext(w);
  },
  // ---------------- advancing the calendar ----------------
  advance() {
    const U_ = FR.U; if (this.userGame()) return 'play';
    this.playWeek(true);
    this.weekly();
    if (U_.week >= this.LAST_WEEK) { this.endSeason(); return 'season-over'; }
    U_.week++;
    this.setupWeek(U_.week);
    if (U_.week === (U_.settings.deadline || 9) + 1) FR.news('The NFL trade deadline has passed', 'Rosters are set for the stretch run.');
    FRPEOPLE.weeklyEvents && FRPEOPLE.weeklyEvents();
    return 'ok';
  },
  weekly() {
    if (FR.U.user && FR.U.user.team && FR.U.user.team[0] === 'N') FR.U.user.scoutPts = Math.min(40, (FR.U.user.scoutPts || 0) + 3); // college-season scouting budget
    const U_ = FR.U; this.heal();
    if (U_.week <= 12) this.poll();
    FRREC.weekly && FRREC.weekly();
    FRNFL.weeklyAI && FRNFL.weeklyAI();
  },
  startSeason() {
    const U_ = FR.U; U_.phase = 'season'; U_.week = 1;
    for (const t of Object.values(U_.teams)) { t.rec = t.id[0] === 'C' ? { w: 0, l: 0, cw: 0, cl: 0, t: 0 } : { w: 0, l: 0, t: 0, dw: 0, dl: 0 }; t.ts = {}; t.prevRank = t.rank; }
    this.schedule(); this.poll(); U_.cfp = null; U_.nflp = null;
    FR.news(`${U_.year} season kicks off`, 'College football and the NFL open the new season.');
  },
  endSeason() {
    const U_ = FR.U; U_.phase = 'awards';
    const sb = U_.games.find((g) => g.y === U_.year && g.nflp === 4), cfp = U_.games.find((g) => g.y === U_.year && g.cfp === 4);
    const rec = { y: U_.year, sb: sb ? this.winner(sb) : null, sbL: sb ? (sb.hs > sb.as ? sb.a : sb.h) : null, cfp: cfp ? this.winner(cfp) : null, cfpL: cfp ? (cfp.hs > cfp.as ? cfp.a : cfp.h) : null, confs: {}, top25: Object.values(U_.teams).filter((t) => t.id[0] === 'C').sort((a, b) => a.rank - b.rank).slice(0, 25).map((t) => [t.id, t.rec.w, t.rec.l]), awards: {} };
    for (const c of this.P4) { const g = U_.games.find((x) => x.y === U_.year && x.cc === c); if (g) rec.confs[c] = this.winner(g); }
    if (rec.sb) FR.news(`${FR.T(rec.sb).name} win Super Bowl`, `They beat the ${FR.T(rec.sbL).name} ${Math.max(sb.hs, sb.as)}-${Math.min(sb.hs, sb.as)}.`, { k: 'big' });
    if (rec.cfp) FR.news(`${FR.T(rec.cfp).name} win the national championship`, `They beat ${FR.T(rec.cfpL).name} ${Math.max(cfp.hs, cfp.as)}-${Math.min(cfp.hs, cfp.as)} in the CFP title game.`, { k: 'big' });
    for (const t of Object.values(U_.teams)) { t.hist.push({ y: U_.year, w: t.rec.w, l: t.rec.l, t: t.rec.t || 0, rk: t.id[0] === 'C' ? t.rank : null, champ: t.id === rec.sb || t.id === rec.cfp }); const hc = FR.Co(t.hc); if (hc) { hc.w += t.rec.w; hc.l += t.rec.l; const h = hc.hist[hc.hist.length - 1]; if (h) { h.w += t.rec.w; h.l += t.rec.l; } } }
    rec.awards = FRAWARDS.compute(); U_.hist.seasons.push(rec);
    this.records();
  },
  // ---------------- records (season + career, college + NFL) ----------------
  REC_KEYS: { pyd: 'Passing yards', ptd: 'Passing TD', ryd: 'Rushing yards', rtd: 'Rushing TD', recyd: 'Receiving yards', rectd: 'Receiving TD', rec: 'Receptions', sck: 'Sacks', dint: 'Interceptions', tkl: 'Tackles' },
  records() {
    const R = FR.U.hist.records;
    for (const p of Object.values(FR.U.players)) {
      const lv = p.team && p.team[0] === 'N' ? 'N' : p.team && p.team[0] === 'C' ? 'C' : null; if (!lv || !p.st.gp) continue;
      for (const k in this.REC_KEYS) { const v = p.st[k] || 0; if (!v) continue; const key = lv + ':s:' + k; if (!R[key] || v > R[key][0]) { if (R[key] && v > R[key][0] && FR.U.year > 0) FR.news(`RECORD: ${FR.name(p)} sets the ${lv === 'N' ? 'NFL' : 'college'} single-season ${this.REC_KEYS[k].toLowerCase()} record`, `${v.toLocaleString()} in ${FR.U.year}.`, { k: 'big', t: p.team }); R[key] = [v, p.id, FR.name(p), FR.U.year, FR.T(p.team).abbr]; } }
    }
  },
  careerRecords() {
    const R = FR.U.hist.records;
    for (const p of Object.values(FR.U.players)) for (const lv of ['N', 'C']) { const T = FR.careerTotals(p, lv); for (const k in this.REC_KEYS) { const v = T[k] || 0; if (!v) continue; const key = lv + ':c:' + k; if (!R[key] || v > R[key][0]) R[key] = [v, p.id, FR.name(p), FR.U.year, p.pos]; } }
  },
  // ---------------- player development (offseason) ----------------
  progress() {
    const U_ = FR.U;
    for (const p of Object.values(U_.players)) {
      if (p.team === 'RET') continue;
      const t = FR.T(p.team), peak = FRD.PEAK[p.pos], D = FRD.DEV[p.dev] || FRD.DEV.N;
      const coach = t ? FR.Co(t.hc) : null, cdev = coach ? (coach.devl - 70) * 0.02 : 0;
      const snaps = U_.year && p.st ? Math.min(1, (p.st.gp || 0) / 10) : 0.3;
      let d;
      if (p.age < peak) {
        const room = Math.max(0, p.pot - p.ovr), rate = (p.age <= 21 ? 0.36 : p.age <= 24 ? 0.3 : 0.2) * D.k;
        d = room * rate * (0.7 + snaps * 0.5 + cdev + (p.train || 0) * 0.04) + FR.gauss() * 1.6;
        if (Math.random() < 0.04 * D.k) { d += U.randi(4, 9); p.pot = Math.min(99, p.pot + U.randi(2, 6)); p.breakout = U_.year; } // late bloomer
        if (Math.random() < 0.05 / D.k) { d = Math.min(d, 0.5); p.pot = Math.max(p.ovr, p.pot - U.randi(2, 6)); } // stalled
      } else d = -(Math.max(0, p.age - peak) * 0.9 + 0.4) * (p.dev === 'X' ? 0.7 : 1) + FR.gauss() * 1.4 + (p.age === peak ? 1 : 0);
      if (p.inj && p.inj.tot >= 20) d -= 1.5;
      d = Math.round(d);
      if (d) for (const k in p.r) { const ath = ['SPD', 'ACC', 'AGI', 'JMP'].includes(k), kk = d < 0 && ath ? 1.4 : d > 0 && ath && p.age > 23 ? 0.4 : 1; p.r[k] = U.clamp(Math.round(p.r[k] + d * kk + FR.gauss() * 0.8), 30, 99); }
      const old = p.ovr; FR.setOvr(p); p.dlt = p.ovr - old; p.b = p.ovr - 8; p.train = 0;
      p.age++; if (p.yr) { if (p.redshirting) { p.redshirting = false; p.rs = true; } else p.yr++; }
      p.mor = U.clamp(Math.round(p.mor * 0.7 + 70 * 0.3), 20, 100); p.form = 0;
    }
  },
  // retirements: NFL veterans by age/decline/injury; older free agents; plus coaches
  retirements() {
    const U_ = FR.U, out = [];
    for (const p of Object.values(U_.players)) {
      const nfl = p.team && (p.team[0] === 'N' || p.team === 'FA'); if (!nfl || p.yr) continue;
      let r = 0; if (p.age >= 31) r = (p.age - 30) * 0.12; if (p.ovr < 62 && p.age >= 28) r += 0.25; if (p.team === 'FA' && p.age >= 27) r += 0.35; if (['K', 'P'].includes(p.pos)) r *= 0.4; if (p.age >= 39) r = 1;
      if (p.inj && p.inj.tot >= 30 && p.age >= 30) r += 0.3;
      if (Math.random() < r) out.push(p);
    }
    for (const p of out) this.retire(p);
    return out;
  },
  retire(p, why) {
    const U_ = FR.U, T = FR.careerTotals(p, 'N'), C = FR.careerTotals(p, 'C'), notable = p.aw.length || (T.gp || 0) > 60 || p.ovr >= 85;
    if (notable) { U_.hist.retired.unshift({ id: p.id, n: FR.name(p), pos: p.pos, y: U_.year, age: p.age, ovr: p.ovr, teams: [...new Set(p.car.map((c) => c.t))], nfl: T, col: C, aw: p.aw.slice(), ap: p.ap, dr: p.dr });
      if (U_.hist.retired.length > 300) U_.hist.retired.length = 300;
      FR.news(`${FR.name(p)} retires`, `${p.pos} · ${U_.hist.retired[0].teams.join(', ')} · ${FR.statLine(p.pos, T)}`, { k: 'tx' }); }
    const t = FR.T(p.team); if (t) { t.ros = t.ros.filter((x) => x !== p.id); FR.dropDepth(t, p.id); }
    if (t && t.id === U_.user.team) FRPEOPLE.queue && FRPEOPLE.queue({ k: 'retire', pid: p.id });
    delete U_.players[p.id];
  },
};

// =====================================================================
//  AWARDS — production + positional context, for college and the NFL
// =====================================================================
const FRAWARDS = {
  sc(p, nfl) {
    const s = p.st, g = Math.max(1, s.gp || 0), k = (nfl ? 17 : 13) / Math.max(g, nfl ? 9 : 7), n = (x) => (s[x] || 0) * k;
    switch (p.pos) {
      case 'QB': return n('pyd') / (nfl ? 4800 : 4300) + n('ptd') / (nfl ? 44 : 42) - n('int') / 60 + n('ryd') / 3000 + n('rtd') / 40;
      case 'HB': return (n('ryd') + n('recyd') * 0.8) / 2000 + (n('rtd') + n('rectd')) / 30;
      case 'WR': case 'TE': return n('recyd') / (p.pos === 'TE' ? 1300 : 1750) + n('rectd') / 20 + n('rec') / 160;
      case 'DE': case 'DT': return n('sck') / 16 + n('tfl') / 30 + n('ff') / 8 + n('tkl') / 200;
      case 'LB': return n('tkl') / 150 + n('sck') / 25 + n('dint') / 10 + n('tfl') / 30;
      case 'CB': case 'S': return n('dint') / 7 + n('pd') / 22 + n('tkl') / 200;
      case 'K': return (s.fga ? (s.fgm || 0) / s.fga : 0) * 0.8 + n('fgm') / 60;
      case 'OT': case 'OG': case 'C': return (p.ovr - 60) / 32 * 0.85;
      default: return 0;
    }
  },
  team(p) { const t = FR.T(p.team); return t ? FRL.pct(t) : 0; },
  compute() {
    const U_ = FR.U, A = {}, give = (p, name, lv) => { if (!p) return; p.aw.push(U_.year + ' ' + name); A[name] = p.id; };
    // ---- college
    const CP = Object.values(U_.players).filter((p) => p.team && p.team[0] === 'C' && (p.st.gp || 0) >= 6);
    const best = (L, f) => L.slice().sort((a, b) => f(b) - f(a))[0];
    const off = CP.filter((p) => ['QB', 'HB', 'WR', 'TE'].includes(p.pos));
    const heis = best(off, (p) => this.sc(p, false) * 1.0 + this.team(p) * 0.7 + (p.pos === 'QB' ? 0.25 : 0) + (FR.T(p.team).rank <= 4 ? 0.2 : 0));
    give(heis, 'Heisman Trophy'); give(best(off, (p) => this.sc(p, false) + this.team(p) * 0.5 + Math.random() * 0.05), 'Maxwell Award'); give(best(CP, (p) => this.sc(p, false) * 0.9 + this.team(p) * 0.6 + Math.random() * 0.08), 'Walter Camp Award');
    const byPos = (pos) => CP.filter((p) => (Array.isArray(pos) ? pos : [pos]).includes(p.pos));
    give(best(byPos('QB'), (p) => this.sc(p)), 'Davey O\'Brien Award'); give(best(byPos('HB'), (p) => this.sc(p)), 'Doak Walker Award'); give(best(byPos('WR'), (p) => this.sc(p)), 'Biletnikoff Award'); give(best(byPos('TE'), (p) => this.sc(p)), 'John Mackey Award');
    give(best(byPos(['OT', 'OG', 'C', 'DT']), (p) => p.ovr + this.team(p) * 6), 'Outland Trophy'); give(best(byPos(['DE', 'DT', 'LB']), (p) => this.sc(p) + p.ovr / 200), 'Lombardi Award');
    give(best(byPos(['DE', 'DT', 'LB', 'CB', 'S']), (p) => this.sc(p) + this.team(p) * 0.3), 'Bednarik Award'); give(best(byPos('LB'), (p) => this.sc(p)), 'Butkus Award'); give(best(byPos('CB'), (p) => this.sc(p)), 'Jim Thorpe Award'); give(best(byPos('C'), (p) => p.ovr + this.team(p) * 5), 'Rimington Trophy'); give(best(byPos('K'), (p) => this.sc(p)), 'Lou Groza Award');
    // All-Americans (first team = best at each starting spot)
    for (const pos in FRD.STARTERS) { const L = byPos(pos).sort((a, b) => (this.sc(b) + b.ovr / 120) - (this.sc(a) + a.ovr / 120)), n = FRD.STARTERS[pos]; L.slice(0, n).forEach((p) => p.aw.push(U_.year + ' First-Team All-American')); L.slice(n, n * 2).forEach((p) => p.aw.push(U_.year + ' Second-Team All-American')); }
    for (const c of FRL.P4) for (const pos in FRD.STARTERS) byPos(pos).filter((p) => FR.T(p.team).conf === c).sort((a, b) => (this.sc(b) + b.ovr / 120) - (this.sc(a) + a.ovr / 120)).slice(0, FRD.STARTERS[pos]).forEach((p) => p.aw.push(U_.year + ' All-' + CONF_NAMES[c]));
    // ---- NFL
    const NP = Object.values(U_.players).filter((p) => p.team && p.team[0] === 'N' && (p.st.gp || 0) >= 8);
    const nOff = NP.filter((p) => ['QB', 'HB', 'WR', 'TE'].includes(p.pos)), nDef = NP.filter((p) => ['DE', 'DT', 'LB', 'CB', 'S'].includes(p.pos));
    give(best(NP.filter((p) => p.pos === 'QB' || this.sc(p, true) > 1.25), (p) => this.sc(p, true) + this.team(p) * 0.9 + (p.pos === 'QB' ? 0.15 : 0)), 'MVP');
    give(best(nOff, (p) => this.sc(p, true) + this.team(p) * 0.2), 'Offensive Player of the Year'); give(best(nDef, (p) => this.sc(p, true) + this.team(p) * 0.15), 'Defensive Player of the Year');
    give(best(nOff.filter((p) => (p.exp || 0) === 0), (p) => this.sc(p, true)), 'Offensive Rookie of the Year'); give(best(nDef.filter((p) => (p.exp || 0) === 0), (p) => this.sc(p, true)), 'Defensive Rookie of the Year');
    give(best(NP.filter((p) => p.cmbk), (p) => this.sc(p, true)), 'Comeback Player of the Year');
    for (const pos in FRD.STARTERS) { const L = NP.filter((p) => p.pos === pos).sort((a, b) => (this.sc(b, true) + b.ovr / 110) - (this.sc(a, true) + a.ovr / 110)), n = FRD.STARTERS[pos]; L.slice(0, n).forEach((p) => p.aw.push(U_.year + ' First-Team All-Pro')); L.slice(n, n * 2).forEach((p) => p.aw.push(U_.year + ' Second-Team All-Pro')); L.slice(0, n * 3).forEach((p) => p.aw.push(U_.year + ' Pro Bowl')); }
    // coaches of the year: biggest overachievement vs roster
    const coy = (lv) => Object.values(U_.teams).filter((t) => t.id[0] === lv).map((t) => [t, FRL.pct(t) * 100 - FR.unitR(t).ovr * 0.6]).sort((a, b) => b[1] - a[1])[0];
    for (const [lv, nm] of [['C', 'College Coach of the Year'], ['N', 'NFL Coach of the Year']]) { const x = coy(lv); if (x) { const c = FR.Co(x[0].hc); if (c) { c.aw = c.aw || []; c.aw.push(U_.year + ' ' + nm); A[nm] = c.id; } } }
    for (const p of NP) p.cmbk = false;
    U_.awardsQueue = Object.entries(A).map(([k, id]) => ({ k, id }));
    return A;
  },
};
