'use strict';
// =====================================================================
//  RECRUITING, TRANSFER PORTAL, NIL & COLLEGE ROSTER TURNOVER
//  Recruits have real preferences; every program (AI included) recruits every week;
//  commitments can flip; the class signs in the offseason and joins the shared database.
// =====================================================================
const SCHOOL_STATE = { BAMA: 'AL', UGA: 'GA', TEX: 'TX', LSU: 'LA', OU: 'OK', TENN: 'TN', TAMU: 'TX', MISS: 'MS', FLA: 'FL', AUB: 'AL', MIZ: 'MO', SCAR: 'SC', ARK: 'AR', UK: 'KY', MSST: 'MS', VAN: 'TN', OSU: 'OH', MICH: 'MI', ORE: 'OR', PSU: 'PA', USC: 'CA', IU: 'IN', IOWA: 'IA', NEB: 'NE', WASH: 'WA', WIS: 'WI', ILL: 'IL', UCLA: 'CA', MINN: 'MN', MSU: 'MI', MD: 'MD', PUR: 'IN', NU: 'IL', RUTG: 'NJ', UTAH: 'UT', KSU: 'KS', BYU: 'UT', ISU: 'IA', OKST: 'OK', TTU: 'TX', ASU: 'AZ', COLO: 'CO', TCU: 'TX', BAY: 'TX', KU: 'KS', ARIZ: 'AZ', CIN: 'OH', HOU: 'TX', UCF: 'FL', WVU: 'WV', CLEM: 'SC', MIA: 'FL', FSU: 'FL', LOU: 'KY', SMU: 'TX', UNC: 'NC', NCST: 'NC', GT: 'GA', VT: 'VA', DUKE: 'NC', PITT: 'PA', SYR: 'NY', STAN: 'CA', UVA: 'VA', BC: 'MA', CAL: 'CA', WAKE: 'NC', ND: 'IN', BSU: 'ID', MEM: 'TN', TUL: 'LA', JMU: 'VA', APP: 'NC', UTSA: 'TX', LIB: 'VA', TOL: 'OH', OHIO: 'OH', MOST: 'MO', NDSU: 'ND', SDST: 'SD', MONT: 'MT', SEMO: 'MO', ILST: 'IL', UNI: 'IA' };
const REGION = { AL: 'SE', GA: 'SE', FL: 'SE', MS: 'SE', LA: 'SE', SC: 'SE', TN: 'SE', AR: 'SE', KY: 'SE', NC: 'SE', VA: 'SE', WV: 'SE', TX: 'SW', OK: 'SW', AZ: 'SW', NM: 'SW', CA: 'W', OR: 'W', WA: 'W', UT: 'W', CO: 'W', NV: 'W', ID: 'W', MT: 'W', HI: 'W', OH: 'MW', MI: 'MW', IN: 'MW', IL: 'MW', WI: 'MW', MN: 'MW', IA: 'MW', MO: 'MW', KS: 'MW', NE: 'MW', ND: 'MW', SD: 'MW', PA: 'NE', NJ: 'NE', NY: 'NE', MD: 'NE', MA: 'NE' };
const FRREC = {
  PITCHES: ['Playing time', 'Program prestige', 'Coaching stability', 'NIL opportunities', 'Close to home', 'Player development', 'Championship contender', 'Academic prestige'],
  // ---------------- class generation ----------------
  newClass(gradYear) {
    const U_ = FR.U, out = [], dist = [[5, 22], [4, 190], [3, 470], [2, 260]];
    for (const [stars, n] of dist) for (let i = 0; i < n; i++) {
      const pos = FR.wpick(FRD.POS, (x) => ({ QB: 6, HB: 7, WR: 12, TE: 5, OT: 8, OG: 7, C: 3, DE: 9, DT: 8, LB: 10, CB: 10, S: 7, K: 1.2, P: 1 }[x]));
      const ovr = U.clamp(Math.round({ 5: 74, 4: 67, 3: 60, 2: 53 }[stars] + FR.gauss() * 3.2), 42, 84);
      const p = FR.genPlayer({ pos, ovr, age: 17, yr: 0, team: 'HS', stars });
      p.pot = U.clamp(Math.round(p.ovr + { 5: 20, 4: 17, 3: 14, 2: 10 }[stars] * (0.5 + Math.random() * 0.9) + (p.dev === 'X' ? 6 : p.dev === 'E' ? 3 : p.dev === 'L' ? -6 : 0)), p.ovr + 2, 99);
      p.grad = gradYear; p.ri = { i: {}, off: [], vis: [], com: null, wants: this.wants(), scout: {}, sig: false, nil: 0, hot: Math.random() };
      p.rating = Math.round((p.ovr * 0.55 + p.pot * 0.45) * 10 + FR.gauss() * 18); // public composite (noisy)
      U_.players[p.id] = p; out.push(p);
    }
    out.sort((a, b) => b.rating - a.rating).forEach((p, i) => { p.ri.nat = i + 1; });
    for (const pos of FRD.POS) out.filter((p) => p.pos === pos).forEach((p, i) => { p.ri.posr = i + 1; });
    const byState = {}; for (const p of out) { byState[p.home] = (byState[p.home] || 0) + 1; p.ri.str = byState[p.home]; }
    U_.recruits = out.map((p) => p.id); U_.recClass = gradYear;
    // early interest from programs near home / big brands
    for (const p of out) for (const t of this.colleges()) { const d = this.fit(p, t); if (d > 0.62 + Math.random() * 0.3) p.ri.i[t.id] = Math.round(d * 25); }
    return out;
  },
  colleges() { return this._c || (this._c = Object.values(FR.U.teams).filter((t) => t.id[0] === 'C')); },
  wants() { const L = this.PITCHES.slice().sort(() => Math.random() - 0.5); return L.slice(0, 3); },
  // how good a school is on each selling point (0..1)
  grade(t, k, p) {
    switch (k) {
      case 'Playing time': { const D = FR.depth(t)[p.pos] || [], n = FRD.STARTERS[p.pos] || 1, bar = D[n - 1] ? D[n - 1].ovr : 50; return U.clamp(1 - (bar - p.ovr - 4) / 22, 0, 1); }
      case 'Program prestige': return (t.pr - 1) / 5;
      case 'Coaching stability': { const c = FR.Co(t.hc); return c ? U.clamp((c.sec || 60) / 100 * 0.6 + Math.min(c.hist.length, 8) / 20, 0, 1) : 0.4; }
      case 'NIL opportunities': return U.clamp((t.nil || 1) / 12, 0, 1);
      case 'Close to home': { const s = SCHOOL_STATE[t.abbr]; return s === p.home ? 1 : REGION[s] === REGION[p.home] ? 0.65 : 0.15; }
      case 'Player development': { const c = FR.Co(t.hc); return c ? (c.devl - 40) / 60 : 0.5; }
      case 'Championship contender': return U.clamp((26 - Math.min(t.rank || 60, 40)) / 25, 0, 1) * 0.7 + (t.pr - 1) / 5 * 0.3;
      case 'Academic prestige': return ['STAN', 'ND', 'NU', 'DUKE', 'MICH', 'UVA', 'CAL', 'VAN', 'WAKE', 'BC', 'UCLA', 'USC', 'GT', 'UNC', 'RICE'].includes(t.abbr) ? 0.95 : 0.4 + Math.random() * 0.05;
    }
    return 0.5;
  },
  fit(p, t) { return p.ri.wants.reduce((a, k, i) => a + this.grade(t, k, p) * [0.45, 0.33, 0.22][i], 0); },
  // ---------------- weekly recruiting (AI + decay + commitments) ----------------
  weekly() {
    const U_ = FR.U; if (!U_.recruits || U_.week > 17) return;
    const R = U_.recruits.map((id) => FR.P(id)).filter((p) => p && p.team === 'HS'), user = U_.user.team;
    // AI programs: each targets needs, aiming at prospects they can realistically land
    for (const t of this.colleges()) {
      if (t.id === user && U_.settings.recruit !== 'auto') continue;
      const need = this.needs(t), slots = this.openSlots(t), tier = this.collegeTier(t);
      const pool = R.filter((p) => !p.ri.sig && Math.abs(this.tierOf(p) - tier) <= 1.3 && (need[p.pos] || 0) > 0);
      const targets = pool.sort((a, b) => (b.rating + (need[b.pos] || 0) * 40 + (p_i(b, t) * 2)) - (a.rating + (need[a.pos] || 0) * 40 + p_i(a, t) * 2)).slice(0, Math.max(10, slots * 2));
      for (const p of targets) { const add = (4 + t.pr * 1.4 + this.fit(p, t) * 8) * (0.6 + Math.random() * 0.8); p.ri.i[t.id] = Math.min(100, (p.ri.i[t.id] || 0) + add); if (!p.ri.off.includes(t.id) && p.ri.i[t.id] > 30) p.ri.off.push(t.id); }
    }
    function p_i(p, t) { return p.ri.i[t.id] || 0; }
    // commitments (and flips)
    for (const p of R) {
      const ent = Object.entries(p.ri.i).filter(([id]) => p.ri.off.includes(id)).sort((a, b) => b[1] - a[1]); if (!ent.length) continue;
      const [top, v] = ent[0], second = ent[1] ? ent[1][1] : 0;
      if (!p.ri.com && U_.week >= 5 && v > 55 && v - second > 12 && Math.random() < 0.35) this.commit(p, top);
      else if (p.ri.com && top !== p.ri.com && v - (p.ri.i[p.ri.com] || 0) > 22 && Math.random() < 0.3) this.commit(p, top, true);
      for (const id in p.ri.i) if (id !== p.ri.com) p.ri.i[id] *= 0.97;
    }
    U_.user.rp = this.weeklyPoints();
  },
  weeklyPoints() { const t = FR.userTeam(); if (!t || t.id[0] !== 'C') return 0; const rc = FR.Co(t.rc); return 60 + Math.round(((rc ? rc.recr : 60) - 60) * 0.5) + (FR.Co(t.hc) ? Math.round((FR.Co(t.hc).recr - 60) * 0.3) : 0); },
  commit(p, tid, flip) {
    const old = p.ri.com; p.ri.com = tid; const t = FR.T(tid), mine = tid === FR.U.user.team || old === FR.U.user.team;
    if (mine || p.stars >= 4) FR.news(`${p.stars}★ ${p.pos} ${FR.name(p)} ${flip ? 'flips from ' + FR.T(old).name + ' to' : 'commits to'} ${t.name}`, `${p.city}, ${p.home} · ${p.hs} · No. ${p.ri.nat} nationally`, { k: 'recruit', t: mine ? FR.U.user.team : null });
    if (tid === FR.U.user.team && (p.stars >= 4 || p.ri.nat <= 150)) FRPEOPLE.queue({ k: 'commit', pid: p.id });
    if (old === FR.U.user.team) FRPEOPLE.queue({ k: 'decommit', pid: p.id, to: tid });
  },
  tierOf(p) { return p.stars + (p.rating > 760 ? 0.5 : 0); },
  collegeTier(t) { return 1 + t.pr * 0.72 + (t.rank <= 15 ? 0.3 : 0); },
  needs(t) {
    const R = FR.roster(t.id), need = {};
    for (const pos in FRD.CROSTER) { const leaving = R.filter((p) => p.pos === pos && (p.yr >= 4 || (p.yr >= 3 && p.ovr >= 80))).length, have = R.filter((p) => p.pos === pos).length - leaving; need[pos] = Math.max(0, FRD.CROSTER[pos] - have + 1); }
    return need;
  },
  openSlots(t) { const R = FR.roster(t.id), leaving = R.filter((p) => p.yr >= 4 || (p.yr >= 3 && p.ovr >= 80)).length; return Math.max(6, 46 - R.length + leaving); },
  // ---------------- user actions ----------------
  cost: { scout: 6, call: 8, pitch: 12, visit: 25, nil: 0 },
  act(pid, kind, extra) {
    const U_ = FR.U, p = FR.P(pid), t = FR.userTeam(); if (!p || p.team !== 'HS' || !t) return 'Not available';
    const c = this.cost[kind]; if (U_.user.rp < c) return 'Not enough recruiting points this week';
    const ri = p.ri; U_.user.rp -= c;
    const base = () => ri.i[t.id] || 0, add = (v) => { ri.i[t.id] = U.clamp(base() + v, 0, 100); };
    if (kind === 'scout') { ri.scout[t.id] = Math.min(3, (ri.scout[t.id] || 0) + 1); return 'Scouted ' + FR.name(p); }
    if (kind === 'call') { add(4 + this.fit(p, t) * 6 + Math.random() * 3); return 'Called ' + FR.name(p); }
    if (kind === 'offer') { U_.user.rp += c; if (!ri.off.includes(t.id)) { ri.off.push(t.id); add(10); } return 'Scholarship offered'; }
    if (kind === 'pitch') { const k = extra, g = this.grade(t, k, p), wi = ri.wants.indexOf(k); const v = wi >= 0 ? g * [16, 12, 9][wi] - 2 : g * 3 - 3; add(v); return v > 6 ? FR.name(p) + ' loved that pitch' : v > 0 ? 'Decent pitch' : 'That pitch didn\'t land'; }
    if (kind === 'visit') { ri.vis.push(t.id); return 'visit'; }
    if (kind === 'nil') { const amt = +extra || 0; if (amt > (t.nil - this.nilCommitted(t))) { return 'Not enough NIL budget'; } ri.nil = amt; add(Math.min(18, amt * 22 * (ri.wants.includes('NIL opportunities') ? 1.6 : 0.8))); return 'NIL offer made'; }
    return '';
  },
  nilCommitted(t) { let s = 0; for (const id of FR.U.recruits || []) { const p = FR.P(id); if (p && p.ri && p.ri.nilT === t.id) s += p.ri.nil || 0; } for (const p of FR.roster(t.id)) s += p.nilDeal || 0; return +s.toFixed(2); },
  // official visit result from the cutscene choices
  visitResult(p, score) { const t = FR.userTeam(); p.ri.i[t.id] = U.clamp((p.ri.i[t.id] || 0) + score, 0, 100); p.ri.visDone = (p.ri.visDone || 0) + 1; },
  // what you can see about a recruit (scouting reduces the fog)
  seen(p) { const lvl = (p.ri && p.ri.scout[FR.U.user.team]) || 0, err = [10, 6, 3, 1][lvl]; const h = (x) => APPEAR.hash(p.id + x) % 1000 / 1000 - 0.5; return { ovr: lvl ? Math.round(p.ovr + h('o') * err) : null, pot: lvl >= 2 ? Math.round(p.pot + h('p') * err) : null, dev: lvl >= 3 ? p.dev : null, lvl }; },
  // ---------------- signing day ----------------
  signingDay() {
    const U_ = FR.U, R = U_.recruits.map((id) => FR.P(id)).filter((p) => p && p.team === 'HS'), signed = [];
    R.sort((a, b) => b.rating - a.rating);
    const room = {}; for (const t of this.colleges()) room[t.id] = Math.max(4, (t.rmax || 47) - FR.roster(t.id).length);
    for (const p of R) {
      let dest = p.ri.com;
      if (!dest || room[dest] <= 0) { const ent = Object.entries(p.ri.i).filter(([id]) => room[id] > 0 && (p.ri.off.includes(id) || p.stars <= 2)).sort((a, b) => b[1] - a[1]); dest = ent[0] ? ent[0][0] : null; }
      if (!dest) { const fall = this.colleges().filter((t) => room[t.id] > 0 && this.collegeTier(t) <= this.tierOf(p) + 0.3).sort(() => Math.random() - 0.5)[0]; dest = fall ? fall.id : null; }
      if (!dest) { delete U_.players[p.id]; continue; }
      room[dest]--; p.ri.sig = true; p.team = null; FR.move(p, dest); p.yr = 1; p.age = 18; p.rs = false;
      p.nil = FR.nilVal(p, FR.T(dest)); if (p.ri.nil && dest === U_.user.team) p.nilDeal = p.ri.nil;
      p.recruited = { y: U_.year, nat: p.ri.nat, stars: p.stars, by: dest };
      signed.push(p);
    }
    // class rankings
    const cls = {}; for (const p of signed) { cls[p.team] = cls[p.team] || { n: 0, pts: 0, five: 0 }; cls[p.team].n++; cls[p.team].pts += Math.max(0, 1000 - p.ri.nat) / 10; if (p.stars === 5) cls[p.team].five++; }
    const order = Object.entries(cls).sort((a, b) => b[1].pts - a[1].pts);
    U_.classRank = order.map(([id, c], i) => ({ id, i: i + 1, n: c.n, five: c.five }));
    const mine = U_.classRank.find((x) => x.id === U_.user.team);
    if (order[0]) FR.news(`${FR.T(order[0][0]).name} sign the nation's No. 1 recruiting class`, `${order[0][1].n} signees, ${order[0][1].five} five-stars.`, { k: 'recruit' });
    if (mine && U_.user.team[0] === 'C') FR.news(`Your ${U_.year + 1} class ranks No. ${mine.i} nationally`, `${mine.n} signees.`, { k: 'recruit', t: U_.user.team });
    for (const p of signed) delete p.ri;
    U_.recruits = []; return signed;
  },
  // ---------------- end of college season: graduation & declarations ----------------
  declarations() {
    const U_ = FR.U, out = [];
    for (const p of Object.values(U_.players)) {
      if (!p.team || p.team[0] !== 'C') continue;
      const maxYr = p.rs ? 5 : 4, exhausted = p.yr >= maxYr || (p.yr >= 4 && !p.rs && true);
      const elig = p.yr >= 3;
      let declare = exhausted;
      if (!declare && elig) { const g = this.draftGrade(p); declare = Math.random() < (g >= 85 ? 0.85 : g >= 79 ? 0.45 : g >= 74 ? 0.12 : 0.02); if (p.team === U_.user.team && declare && g >= 76) { FRPEOPLE.queue({ k: 'declare', pid: p.id }); } }
      if (declare) { p.declared = U_.year; out.push(p); }
    }
    FR.news(`${out.filter((p) => p.yr < 4).length} underclassmen declare for the NFL Draft`, 'The draft pool is set.', { k: 'draft' });
    return out;
  },
  draftGrade(p) { return p.ovr * 0.72 + p.pot * 0.2 + (FRD.POS_VALUE[p.pos] - 1) * 6 + (p.aw.filter((a) => a.startsWith(String(FR.U.year))).length * 1.5); },
  // ---------------- transfer portal ----------------
  openPortal() {
    const U_ = FR.U, out = [];
    for (const t of this.colleges()) {
      const D = FR.depth(t);
      for (const p of FR.roster(t.id)) {
        if (p.declared || p.yr >= (p.rs ? 5 : 4)) continue;
        const idx = (D[p.pos] || []).indexOf(p), starter = idx >= 0 && idx < (FRD.STARTERS[p.pos] || 1);
        let r = 0.025; if (!starter && p.ovr >= 70) r += 0.12; if (!starter && idx > (FRD.STARTERS[p.pos] || 1) + 1) r += 0.05; if (p.mor < 45) r += 0.18; if (t.coachChanged) r += 0.08; if (p.pers.includes('Ambitious')) r += 0.04; if (p.pers.includes('Loyal')) r -= 0.04; if ((p.tr || 50) > 70 && t.id === U_.user.team) r -= 0.06;
        if (t.id === U_.user.team && p.promise) r -= 0.08;
        if (Math.random() < r) { p.port = { from: t.id, i: {}, y: U_.year }; out.push(p); }
      }
    }
    U_.portal = out.map((p) => p.id);
    const mine = out.filter((p) => p.port.from === U_.user.team);
    FR.news(`Transfer portal opens: ${out.length} players enter`, mine.length ? `${mine.length} from your program.` : '', { k: 'portal' });
    for (const p of mine.filter((p) => p.ovr >= 72).slice(0, 2)) FRPEOPLE.queue({ k: 'portalEnter', pid: p.id });
    return out;
  },
  portalOffer(pid) { const p = FR.P(pid), t = FR.userTeam(); if (!p || !p.port) return; p.port.i[t.id] = (p.port.i[t.id] || 0) + 20 + this.grade(t, 'Playing time', p) * 25 + t.pr * 3 + (p.port.nil ? 10 : 0); },
  closePortal() {
    const U_ = FR.U, P = (U_.portal || []).map((id) => FR.P(id)).filter(Boolean);
    for (const p of P.sort((a, b) => b.ovr - a.ovr)) {
      for (const t of this.colleges()) { if (t.id === p.port.from || t.id === U_.user.team) continue; const pt = this.grade(t, 'Playing time', p); if (pt > 0.55 && Math.random() < 0.4) p.port.i[t.id] = (p.port.i[t.id] || 0) + pt * 30 + t.pr * 4 + Math.random() * 15; }
      const ent = Object.entries(p.port.i).filter(([id]) => FR.roster(id).length < 48).sort((a, b) => b[1] - a[1]);
      const from = FR.T(p.port.from);
      if (ent.length && ent[0][1] > 25) { const to = FR.T(ent[0][0]); FR.move(p, to.id); p.transfers = (p.transfers || []).concat([{ y: U_.year, from: from.abbr, to: to.abbr }]); FR.tx('transfer', { pid: p.id, from: from.id, to: to.id }); if (to.id === U_.user.team || from.id === U_.user.team || p.ovr >= 78) FR.news(`${FR.name(p)} transfers from ${from.name} to ${to.name}`, `${p.pos} · ${p.ovr} OVR`, { k: 'portal', t: to.id === U_.user.team || from.id === U_.user.team ? U_.user.team : null }); }
      else if (Math.random() < 0.5) { FR.move(p, p.port.from); } else { const t = FR.T(p.team); if (t) { t.ros = t.ros.filter((x) => x !== p.id); } delete U_.players[p.id]; }
      if (U_.players[p.id]) delete p.port;
    }
    U_.portal = [];
  },
  // graduates who weren't drafted: best become undrafted free agents, the rest leave football
  graduates() {
    for (const p of Object.values(FR.U.players)) {
      if (!p.team || p.team[0] !== 'C' || !p.declared) continue;
      const t = FR.T(p.team); t.ros = t.ros.filter((x) => x !== p.id); FR.dropDepth(t, p.id);
      if (p.ovr >= 60 && FR.U.mode !== 'college') { p.team = 'FA'; p.yr = 0; p.col = t.abbr; p.exp = 0; p.dr = { y: FR.U.year + 1, udfa: 1 }; p.udfa = 1; }
      else delete FR.U.players[p.id];
      delete p.declared;
    }
  },
  // keep college rosters at 50 (cut the weakest walk-ons) and fill holes with walk-ons
  trim() {
    for (const t of this.colleges()) {
      const cut = (p) => { t.ros = t.ros.filter((x) => x !== p.id); FR.dropDepth(t, p.id); delete FR.U.players[p.id]; };
      if (!t.rmax) for (const pos in FRD.CROSTER) FR.roster(t.id).filter((p) => p.pos === pos).sort((a, b) => (b.ovr + b.pot * 0.3) - (a.ovr + a.pot * 0.3)).slice(FRD.CROSTER[pos] + 2).forEach(cut);
      FR.roster(t.id).sort((a, b) => (b.ovr + b.pot * 0.3) - (a.ovr + a.pot * 0.3)).slice(t.rmax || 47).forEach(cut);
      const need = this.needs(t); for (const pos in FRD.CROSTER) { const have = FR.roster(t.id).filter((p) => p.pos === pos).length; for (let i = have; i < FRD.CROSTER[pos]; i++) { const p = FR.genPlayer({ pos, ovr: FR.collegeLevel(t) - 12 + U.randi(-3, 3), age: 18, yr: 1, team: t.id, stars: 2 }); p.walkon = 1; p.num = FR.freeNum(t, p); FR.add(p); } }
    }
  },
};
