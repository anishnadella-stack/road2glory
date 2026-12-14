'use strict';
// =====================================================================
//  NFL FRONT OFFICE — contracts & salary cap, re-signing, franchise tags, free agency
//  with competing offers, trades with team strategies and counteroffers, the draft
//  (scouting fog, combine, interviews), UDFA, cutdowns, IR and practice squad.
// =====================================================================
const FRCAP = {
  // market value in $M/yr
  value(p, y) {
    const capK = FR.cap(y) / FRD.CAP0, minS = 0.885 * capK + Math.min(6, p.exp || 0) * 0.12 * capK;
    const q = Math.pow(U.clamp((p.ovr - 58) / 41, 0, 1), 2.35), ageK = p.age > 30 ? Math.max(0.35, 1 - (p.age - 30) * 0.11) : p.age < 25 ? 1.04 : 1;
    return +(Math.max(minS, FRD.MARKET[p.pos] * capK * q * ageK)).toFixed(2);
  },
  newContract(p, perYear, yrs, y0, o = {}) {
    yrs = U.clamp(Math.round(yrs), 1, 6); const tot = perYear * yrs, bonShare = o.rookie ? 0.55 : perYear > 12 ? 0.32 : perYear > 4 ? 0.2 : 0.06;
    const bon = +(tot * bonShare).toFixed(2), pr = Math.min(5, yrs), baseTot = tot - bon, sal = [];
    for (let i = 0; i < yrs; i++) sal.push(+(baseTot / yrs * (0.82 + i * (0.36 / Math.max(1, yrs - 1)))).toFixed(2));
    const gtdYrs = o.rookie ? (o.rd === 1 ? yrs : 1) : perYear > 20 ? 2 : perYear > 8 ? 1 : 0;
    return { y0, yrs, sal, bon, pr, gtd: sal.slice(0, gtdYrs).reduce((a, b) => a + b, 0) + bon, gy: gtdYrs, aav: +(tot / yrs).toFixed(2), rookie: !!o.rookie, tag: !!o.tag };
  },
  idx(c, y) { return (y || FR.U.year) - c.y0; },
  left(c, y) { return c ? c.yrs - this.idx(c, y) : 0; },
  hit(c, y) { if (!c) return 0; const i = this.idx(c, y); if (i < 0 || i >= c.yrs) return 0; return +(c.sal[i] + (i < c.pr ? c.bon / c.pr : 0)).toFixed(2); },
  dead(c, y) { if (!c) return 0; const i = this.idx(c, y); if (i >= c.yrs) return 0; let d = 0; for (let k = Math.max(0, i); k < c.pr; k++) d += c.bon / c.pr; for (let k = Math.max(0, i); k < c.gy; k++) d += c.sal[k]; return +d.toFixed(2); },
  used(t, y) { y = y || FR.U.year; let s = 0; for (const p of FR.roster(t.id)) s += this.hit(p.con, y); s += (t.deadCap && t.deadCap[y]) || 0; return +s.toFixed(2); },
  space(t, y) { return +(FR.cap(y) - this.used(t, y)).toFixed(2); },
  // restructure: turn base salary above the minimum into prorated bonus (more space now, more later)
  restructure(p) {
    const c = p.con; if (!c || this.left(c) < 2) return 0; const i = this.idx(c), conv = Math.max(0, c.sal[i] - 1.2); if (conv < 1) return 0;
    const n = Math.min(5, c.yrs - i), add = conv / n; c.sal[i] -= conv;
    for (let k = i; k < i + n; k++) c.sal[k] = +(c.sal[k] + add).toFixed(2);
    c.gy = Math.max(c.gy, i + n); c.restr = (c.restr || 0) + 1; return +(conv - add).toFixed(2);
  },
  tagValue(pos, y) { return +(FRD.MARKET[pos] * (FR.cap(y) / FRD.CAP0) * 0.86).toFixed(2); },
  rookie(p, pk, rd, y, team) { const tot = Math.max(4.2, 57.3 * Math.exp(-0.0285 * (pk - 1))) * (FR.cap(y) / FRD.CAP0); return this.newContract(p, tot / 4, 4, y, { rookie: true, rd }); },
  // what a player wants from you, given mood, trust and team situation
  demand(p, t) { const v = this.value(p); let k = 1.05; if (p.mor < 50) k += 0.08; if ((p.tr || 50) > 70) k -= 0.06; if (p.pers.includes('Ambitious')) k += 0.06; if (p.pers.includes('Loyal') && p.team === t.id) k -= 0.07; if (t && FRL.pct(t) > 0.65) k -= 0.03; return { aav: +(v * k).toFixed(2), yrs: p.age >= 31 ? U.randi(1, 2) : p.age >= 28 ? U.randi(2, 3) : U.randi(3, 5) }; },
  fmt(m) { return m >= 1 ? '$' + m.toFixed(m >= 10 ? 1 : 2) + 'M' : '$' + Math.round(m * 1000) + 'K'; },
};

const FRNFL = {
  teams() { return this._n || (this._n = Object.values(FR.U.teams).filter((t) => t.id[0] === 'N')); },
  // ---------------- trade values ----------------
  pv(p, forT) {
    if (!p) return 0; const strat = forT ? forT.strat : 'balanced', peak = FRD.PEAK[p.pos];
    let v = Math.pow(1.12, p.ovr - 60) * 70 * FRD.POS_VALUE[p.pos];
    const yrsToPeak = peak - p.age; v *= yrsToPeak >= 0 ? 1 + Math.min(4, yrsToPeak) * (strat === 'rebuild' ? 0.08 : 0.03) : Math.max(0.25, 1 + yrsToPeak * (strat === 'rebuild' ? 0.2 : 0.12));
    v *= { X: 1.3, E: 1.15, N: 1, S: 0.9, L: 0.8 }[p.dev] || 1;
    if (p.con) { const surplus = FRCAP.value(p) - FRCAP.hit(p.con); v *= U.clamp(1 + surplus / 25, 0.55, 1.4); }
    if (p.inj && p.inj.w > 6) v *= 0.75; if (strat === 'contend') v *= 1 + (p.ovr - 75) * 0.01;
    return Math.round(Math.max(5, v));
  },
  projPick(teamId, r) { const t = FR.T(teamId), rank = FRNFL.teams().slice().sort((a, b) => FRL.pct(a) - FRL.pct(b) || FR.unitR(a).ovr - FR.unitR(b).ovr).indexOf(t); return (r - 1) * 32 + (rank >= 0 ? rank + 1 : 16); },
  pickV(pk, forT) { const n = this.projPick('N' + pk.from, pk.r); return Math.round(FRD.pickVal(n) * (pk.y > FR.U.year + (FR.U.phase === 'draft' ? 0 : 1) ? 0.82 : 1) * (forT && forT.strat === 'rebuild' ? 1.2 : forT && forT.strat === 'contend' ? 0.85 : 1)); },
  pickName(pk) { return `${pk.y} Rd ${pk.r}${pk.from ? ' (' + pk.from + ')' : ''}`; },
  // evaluate a trade from the AI team's side: gets[] / gives[] are {p:id}|{pick:obj}
  evalTrade(ai, gets, gives) {
    const val = (a) => a.p ? this.pv(FR.P(a.p), ai) : this.pickV(a.pick, ai);
    let g = gets.reduce((s, a) => s + val(a), 0), v = gives.reduce((s, a) => s + val(a), 0);
    // cap check
    let capD = 0; for (const a of gets) if (a.p) capD += FRCAP.hit(FR.P(a.p).con); for (const a of gives) if (a.p) capD -= FRCAP.hit(FR.P(a.p).con);
    const capOK = FRCAP.space(ai) - capD > -1;
    const greed = { normal: 1.06, hard: 1.15, easy: 0.98 }[FR.U.settings.trades] || 1.06;
    return { get: g, give: v, ok: capOK && g >= v * greed, capOK, gap: Math.round(v * greed - g) };
  },
  counter(ai, user, gets, gives) {
    const e = this.evalTrade(ai, gets, gives); if (e.ok) return null; if (!e.capOK) return { msg: `${ai.name} can't fit that salary under the cap.` };
    // ask for the smallest extra asset that closes the gap
    const opts = [];
    for (const p of FR.roster(user.id)) if (!gets.some((a) => a.p === p.id)) opts.push({ a: { p: p.id }, v: this.pv(p, ai) });
    for (const pk of user.picks) if (!gets.some((a) => a.pick === pk)) opts.push({ a: { pick: pk }, v: this.pickV(pk, ai) });
    const fit = opts.filter((o) => o.v >= e.gap).sort((a, b) => a.v - b.v)[0];
    return fit ? { add: fit.a, msg: `${ai.name} would do it if you add ${fit.a.p ? FR.name(FR.P(fit.a.p)) : this.pickName(fit.a.pick)}.` } : { msg: `${ai.name} isn't interested — the value gap is too big.` };
  },
  execTrade(A, B, aGives, bGives) {
    for (const x of aGives) { if (x.p) { const p = FR.P(x.p); FR.move(p, B.id); p.tradedY = FR.U.year; } else { A.picks = A.picks.filter((k) => k !== x.pick); B.picks.push(x.pick); } }
    for (const x of bGives) { if (x.p) { const p = FR.P(x.p); FR.move(p, A.id); p.tradedY = FR.U.year; } else { B.picks = B.picks.filter((k) => k !== x.pick); A.picks.push(x.pick); } }
    const d = (L) => L.map((x) => x.p ? FR.name(FR.P(x.p)) : this.pickName(x.pick)).join(', ');
    FR.tx('trade', { a: A.id, b: B.id, ag: d(aGives), bg: d(bGives) });
    FR.news(`TRADE: ${A.name} send ${d(aGives)} to the ${B.name} for ${d(bGives)}`, '', { k: 'trade', t: [A.id, B.id].includes(FR.U.user.team) ? FR.U.user.team : null });
  },
  // AI-to-AI trades before the deadline (contenders buy, rebuilders sell)
  weeklyAI() {
    const U_ = FR.U; if (U_.phase !== 'season') return;
    if (U_.week <= (U_.settings.deadline || 9) && Math.random() < 0.28) {
      const buyers = this.teams().filter((t) => t.id !== U_.user.team && FRL.pct(t) >= 0.55), sellers = this.teams().filter((t) => t.id !== U_.user.team && FRL.pct(t) < 0.4);
      const B = U.pick(buyers.length ? buyers : this.teams()), S = U.pick(sellers.length ? sellers : this.teams());
      if (B && S && B !== S) { const vet = FR.roster(S.id).filter((p) => p.age >= 27 && p.ovr >= 76).sort((a, b) => b.ovr - a.ovr)[0]; const pk = B.picks.filter((k) => k.r <= 4 && k.y === U_.year + 1).sort((a, b) => b.r - a.r)[0];
        if (vet && pk && this.evalTrade(S, [{ pick: pk }], [{ p: vet.id }]).ok && FRCAP.space(B) > FRCAP.hit(vet.con)) this.execTrade(S, B, [{ p: vet.id }], [{ pick: pk }]); }
    }
    // injury replacements from free agency
    for (const t of this.teams()) { if (t.id === U_.user.team) continue; const D = FR.depth(t); for (const pos in FRD.STARTERS) { const healthy = D[pos].filter((p) => !(p.inj && p.inj.w > 0)).length; if (healthy < FRD.STARTERS[pos]) { const fa = this.fa().filter((p) => p.pos === pos).sort((a, b) => b.ovr - a.ovr)[0]; if (fa && FRCAP.space(t) > 1.5) this.sign(t, fa, FRCAP.value(fa), 1, true); } } }
  },
  fa() { return Object.values(FR.U.players).filter((p) => p.team === 'FA'); },
  sign(t, p, aav, yrs, quiet) {
    FR.move(p, t.id); p.con = FRCAP.newContract(p, aav, yrs, FR.U.year + (FR.U.phase === 'season' ? 0 : FR.U.phase === 'preseason' ? 0 : 1)); delete p.offers;
    FR.tx('sign', { pid: p.id, t: t.id, aav, yrs }); if (!quiet || p.ovr >= 80 || t.id === FR.U.user.team) FR.news(`${t.name} sign ${p.pos} ${FR.name(p)}`, `${yrs} yr${yrs > 1 ? 's' : ''}, ${FRCAP.fmt(aav * yrs)} (${FRCAP.fmt(aav)}/yr)`, { k: 'tx', t: t.id === FR.U.user.team ? t.id : null });
  },
  release(t, p, quiet) {
    const d = FRCAP.dead(p.con); t.deadCap = t.deadCap || {}; t.deadCap[FR.U.year] = +((t.deadCap[FR.U.year] || 0) + d).toFixed(2);
    FR.move(p, 'FA'); p.team = 'FA'; p.con = null; FR.tx('release', { pid: p.id, t: t.id, dead: d });
    if (!quiet || p.ovr >= 78) FR.news(`${t.name} release ${p.pos} ${FR.name(p)}`, d ? `${FRCAP.fmt(d)} in dead money.` : '', { k: 'tx', t: t.id === FR.U.user.team ? t.id : null });
    return d;
  },
  // ---------------- offseason: contracts ----------------
  expiring(t) { return FR.roster(t.id).filter((p) => p.con && FRCAP.left(p.con, FR.U.year + 1) <= 0); },
  aiResign() {
    for (const t of this.teams()) { if (t.id === FR.U.user.team) continue;
      for (const p of this.expiring(t).sort((a, b) => b.ovr - a.ovr)) { const d = FRCAP.demand(p, t), keep = p.ovr >= 74 && p.age <= 31 && FRCAP.space(t, FR.U.year + 1) > d.aav + 5;
        if (keep && Math.random() < 0.75) { p.con = FRCAP.newContract(p, d.aav * U.rand(0.95, 1.05), d.yrs, FR.U.year + 1); FR.tx('extend', { pid: p.id, t: t.id }); if (p.ovr >= 84) FR.news(`${t.name} re-sign ${FR.name(p)}`, `${d.yrs} yrs, ${FRCAP.fmt(d.aav)}/yr`, { k: 'tx' }); }
        else if (p.ovr >= 86 && !t.tagged) { t.tagged = p.id; p.con = FRCAP.newContract(p, FRCAP.tagValue(p.pos, FR.U.year + 1), 1, FR.U.year + 1, { tag: true }); FR.news(`${t.name} use the franchise tag on ${FR.name(p)}`, '', { k: 'tx' }); }
        else { t.ros = t.ros.filter((x) => x !== p.id); FR.dropDepth(t, p.id); p.team = 'FA'; p.con = null; p.prevTeam = t.id; }
      } t.tagged = null; }
  },
  userExpire() { const t = FR.userTeam(); for (const p of this.expiring(t)) if (!p.resigned) { t.ros = t.ros.filter((x) => x !== p.id); FR.dropDepth(t, p.id); p.team = 'FA'; p.con = null; p.prevTeam = t.id; FR.news(`${FR.name(p)} hits free agency`, `${p.pos} · ${p.ovr} OVR`, { k: 'tx', t: t.id }); } },
  // ---------------- free agency (3 rounds of competing offers) ----------------
  faRound() {
    const U_ = FR.U, y = U_.year + 1, pool = this.fa().filter((p) => p.ovr >= 55).sort((a, b) => b.ovr - a.ovr);
    for (const t of this.teams()) { if (t.id === U_.user.team) continue;
      let space = FRCAP.space(t, y) - 8; const D = FR.depth(t);
      for (const pos in FRD.NROSTER) { const have = (D[pos] || []).length, star = (D[pos] || [])[0]; const need = have < FRD.NROSTER[pos] || (star && star.ovr < 74); if (!need) continue;
        const cand = pool.find((p) => p.pos === pos && !(p.offers && p.offers.some((o) => o.t === t.id)) && FRCAP.value(p, y) < space && (t.strat !== 'rebuild' || p.age <= 28));
        if (cand) { const aav = FRCAP.value(cand, y) * U.rand(0.92, 1.15); cand.offers = (cand.offers || []).concat([{ t: t.id, aav: +aav.toFixed(2), yrs: cand.age >= 30 ? U.randi(1, 2) : U.randi(2, 4) }]); space -= aav; } }
    }
    // players decide: money, winning, playing time, coach/scheme, loyalty
    for (const p of pool) { if (!p.offers || !p.offers.length) continue;
      const sc = (o) => { const t = FR.T(o.t), pt = (FR.depth(t)[p.pos] || [])[0], start = !pt || pt.ovr < p.ovr ? 1 : 0.3; return o.aav / Math.max(0.5, FRCAP.value(p, y)) * (p.pers.includes('Ambitious') ? 0.75 : 0.6) + FRL.pct(t) * (p.pers.includes('Competitive') ? 0.35 : 0.2) + start * 0.18 + (p.prevTeam === o.t && p.pers.includes('Loyal') ? 0.2 : 0) + (o.user ? (FR.T(o.t).chem - 60) * 0.004 : 0); };
      const best = p.offers.slice().sort((a, b) => sc(b) - sc(a))[0];
      if (sc(best) > 0.62 || Math.random() < 0.5) { const t = FR.T(best.t); this.sign(t, p, best.aav, best.yrs, p.ovr < 80); if (best.user) FRPEOPLE.queue({ k: 'signed', pid: p.id }); }
      else if (p.offers.some((o) => o.user)) FR.news(`${FR.name(p)} is still weighing offers`, '', { k: 'tx', t: FR.U.user.team });
    }
    for (const p of pool) if (p.team === 'FA') p.offers = (p.offers || []).filter((o) => o.user);
  },
  // ---------------- draft ----------------
  draftOrder() {
    const U_ = FR.U, T = this.teams(), exit = {};
    for (const g of U_.games.filter((g) => g.y === U_.year && g.nflp)) { const l = g.hs > g.as ? g.a : g.h; exit[l] = g.nflp; if (g.nflp === 4) exit[FRL.winner(g)] = 5; }
    const ord = T.slice().sort((a, b) => (exit[a.id] || 0) - (exit[b.id] || 0) || FRL.pct(a) - FRL.pct(b) || ((a.rec.pf || 0) - (a.rec.pa || 0)) - ((b.rec.pf || 0) - (b.rec.pa || 0)));
    const out = []; for (let r = 1; r <= 7; r++) ord.forEach((t, i) => { const pk = (r - 1) * 32 + i + 1; const holder = T.find((x) => x.picks.some((k) => k.y === U_.year + 1 && k.r === r && k.from === t.abbr)) || t; out.push({ pk, r, team: holder.id, orig: t.abbr }); });
    return out;
  },
  startDraft() {
    const U_ = FR.U, y = U_.year + 1, pool = Object.values(U_.players).filter((p) => p.declared).sort((a, b) => FRREC.draftGrade(b) - FRREC.draftGrade(a));
    for (const p of pool) { p.comb = p.comb || this.combine(p); p.pg = Math.round(FRREC.draftGrade(p) * 10) / 10; }
    U_.draft = { y, order: this.draftOrder(), pool: pool.map((p) => p.id), i: 0, picks: [], board: (U_.draft && U_.draft.board) || (U_.user.fboard || []).filter((id) => pool.some((p) => p.id === id)), int: (U_.draft && U_.draft.int) || {} };
    return U_.draft;
  },
  combine(p) {
    const r = (k) => p.r[k] != null ? p.r[k] : p.b + 8, ol = ['OT', 'OG', 'C', 'DT'].includes(p.pos);
    return { forty: +(4.22 + (99 - r('SPD')) * 0.021 + (ol ? 0.35 : 0) + FR.gauss() * 0.04).toFixed(2), bench: Math.round(10 + (r('STR') - 55) * 0.55 + FR.gauss() * 2), vert: +(27 + (r('JMP') - 50) * 0.3 + FR.gauss()).toFixed(1), broad: Math.round(104 + (r('JMP') - 50) * 0.55 + FR.gauss() * 3), cone: +(7.6 - (r('AGI') - 50) * 0.022 + (ol ? 0.3 : 0) + FR.gauss() * 0.05).toFixed(2), shuttle: +(4.65 - (r('AGI') - 50) * 0.014 + (ol ? 0.2 : 0) + FR.gauss() * 0.04).toFixed(2), med: Math.random() < 0.08 ? 'Flagged' : 'Cleared' };
  },
  // what your scouts think (fog shrinks with scouting effort and scout quality)
  scouted(p) { const D = FR.U.draft || {}, lvl = (FR.U.user.scout && FR.U.user.scout[p.id]) || 0, acc = (FR.U.user.scoutAcc || 70); const err = (lvl >= 2 ? 2 : lvl === 1 ? 4.5 : 8) * (1.4 - acc / 100); const h = (x) => APPEAR.hash(p.id + x + (FR.U.year)) % 1000 / 1000 - 0.5; return { grade: Math.round((FRREC.draftGrade(p) + h('g') * err * 2) * 10) / 10, pot: lvl >= 1 ? U.clamp(Math.round(p.pot + h('p') * err * 1.6), 40, 99) : null, dev: lvl >= 2 ? p.dev : null, lvl }; },
  aiPick(t, D) {
    const pool = D.pool.map((id) => FR.P(id)).filter((p) => p && p.declared), need = {};
    const Dp = FR.depth(t); for (const pos in FRD.STARTERS) { const s = (Dp[pos] || []).slice(0, FRD.STARTERS[pos]); need[pos] = s.length < FRD.STARTERS[pos] ? 8 : Math.max(0, 80 - Math.min(...s.map((p) => p.ovr))) * 0.35; }
    const gmPhil = t.gm ? t.gm.phil : '';
    return pool.slice(0, 40).sort((a, b) => this.boardScore(b, need, gmPhil, t) - this.boardScore(a, need, gmPhil, t))[0];
  },
  boardScore(p, need, phil, t) { const noise = (APPEAR.hash(p.id + t.id) % 100) / 100 * 3 - 1.5; return FRREC.draftGrade(p) + (need[p.pos] || 0) * 0.5 + (phil === 'Quarterback first' && p.pos === 'QB' ? 4 : 0) + (phil === 'Analytics & value' ? (FRD.POS_VALUE[p.pos] - 1) * 4 : 0) + noise + (p.comb && p.comb.med === 'Flagged' ? -3 : 0); },
  makePick(pid) {
    const U_ = FR.U, D = U_.draft, slot = D.order[D.i], t = FR.T(slot.team), p = FR.P(pid);
    D.pool = D.pool.filter((x) => x !== pid); const col = FR.T(p.team);
    if (col) { col.ros = col.ros.filter((x) => x !== p.id); FR.dropDepth(col, p.id); }
    p.col = col ? col.abbr : p.col; p.team = null; FR.move(p, t.id); p.yr = 0; p.exp = 0; delete p.declared;
    p.dr = { y: D.y, rd: slot.r, pk: slot.pk, team: t.abbr, col: p.col };
    p.con = FRCAP.rookie(p, slot.pk, slot.r, D.y, t);
    t.picks = t.picks.filter((k) => !(k.y === D.y && k.r === slot.r && k.from === slot.orig));
    D.picks.push({ pk: slot.pk, r: slot.r, t: t.id, pid: p.id, n: FR.name(p), pos: p.pos, col: p.col, g: Math.round(FRREC.draftGrade(p)) });
    D.i++;
    if (slot.pk <= 10 || t.id === U_.user.team || (col && col.id === U_.user.team) || (p.pos === 'QB' && slot.r === 1)) FR.news(`Pick ${slot.pk}: ${t.name} select ${p.pos} ${FR.name(p)}, ${p.col}`, `Former ${col ? col.name : p.col} ${p.pos}${p.aw.length ? ' · ' + p.aw.slice(-2).join(', ') : ''}`, { k: 'draft', t: (t.id === U_.user.team || (col && col.id === U_.user.team)) ? U_.user.team : null });
    return slot;
  },
  finishDraft() {
    const U_ = FR.U, D = U_.draft; U_.hist.drafts.push({ y: D.y, picks: D.picks });
    // undrafted: teams fill rosters to 53 with the best remaining
    const und = D.pool.map((id) => FR.P(id)).filter(Boolean).sort((a, b) => b.ovr - a.ovr);
    for (const p of und) { const col = FR.T(p.team); if (col) { col.ros = col.ros.filter((x) => x !== p.id); FR.dropDepth(col, p.id); } p.col = col ? col.abbr : p.col; p.team = 'FA'; p.yr = 0; p.exp = 0; delete p.declared; p.dr = { y: D.y, udfa: 1 }; }
    for (const t of this.teams()) { if (t.id === U_.user.team) continue; let n = FR.roster(t.id).length; for (const p of und) { if (n >= 53) break; if (p.team !== 'FA') continue; if (Math.random() < 0.35) { this.sign(t, p, 0.885 * FR.cap(D.y) / FRD.CAP0, 3, true); n++; } } }
    U_.draft.done = true;
    // grade every class
    const g = {}; for (const pk of D.picks) { g[pk.t] = g[pk.t] || []; g[pk.t].push(pk.g - (60 - pk.pk / 4)); }
    D.grades = {}; for (const id in g) { const v = g[id].reduce((a, b) => a + b, 0) / g[id].length; D.grades[id] = v > 22 ? 'A' : v > 17 ? 'B+' : v > 12 ? 'B' : v > 7 ? 'C+' : v > 2 ? 'C' : 'D'; }
  },
  // ---------------- the 2027 draft from real rosters ----------------
  // The real rosters are the 2026 season. Before the universe's first (2027) season, 2026 seniors and
  // the juniors good enough to leave go through a 2027 draft (order: weakest NFL roster first), and every
  // returning real player moves up a class. So the next drafts (2028, 2029, 2030) are built from the
  // real 2026 juniors, sophomores and freshmen as they develop.
  realDraft(y) {
    const U_ = FR.U, real = Object.values(U_.players).filter((p) => p.real && p.team && p.team[0] === 'C');
    for (const p of real) { const g = FRREC.draftGrade(p); if (p.yr >= 4 || (p.yr === 3 && Math.random() < (g >= 84 ? 0.85 : g >= 79 ? 0.4 : g >= 75 ? 0.1 : 0))) p.declared = y; }
    const pool = real.filter((p) => p.declared).sort((a, b) => FRREC.draftGrade(b) - FRREC.draftGrade(a));
    for (const p of pool) { p.comb = this.combine(p); p.pg = Math.round(FRREC.draftGrade(p) * 10) / 10; p.ovr = Math.max(p.ovr - 6, 45); p.pot = Math.max(p.pot, p.ovr + 4); } // college → NFL rating scale
    const order = this.teams().slice().sort((a, b) => FR.unitR(a).ovr - FR.unitR(b).ovr), out = [];
    for (let r = 1; r <= 7; r++) order.forEach((t, i) => out.push({ pk: (r - 1) * 32 + i + 1, r, team: t.id, orig: t.abbr }));
    const keep = U_.draft; U_.draft = { y, order: out, pool: pool.map((p) => p.id), i: 0, picks: [], board: [], int: {} };
    while (U_.draft.i < out.length && U_.draft.pool.length) { const slot = out[U_.draft.i], p = this.aiPick(FR.T(slot.team), U_.draft); if (!p) break; this.makePick(p.id); }
    const D = U_.draft; U_.hist.drafts.push({ y, picks: D.picks, real: true });
    for (const id of D.pool) { const p = FR.P(id); if (!p) continue; const col = FR.T(p.team); if (col) { col.ros = col.ros.filter((x) => x !== p.id); FR.dropDepth(col, p.id); } p.col = col ? col.abbr : p.col; p.team = 'FA'; p.yr = 0; p.exp = 0; delete p.declared; p.dr = { y, und: 1, col: p.col }; }
    U_.draft = keep;
    for (const t of this.teams()) t.picks = t.picks.filter((k) => k.y !== y);
    // returning real players move up a class; real programs refill the spots seniors left
    for (const p of real) if (p.team && p.team[0] === 'C') { p.yr++; p.age++; }
    for (const t of Object.values(U_.teams)) if (t.id[0] === 'C' && t.real) FR.topup(t, FR.realBase(t));
    this.cutdown();
    FR.news(`${y} NFL Draft: ${D.picks[0] ? D.picks[0].n + ' goes No. 1 to ' + FR.T(D.picks[0].t).name : ''}`, `This draft class comes from real 2026 college seniors and early entrants on the programs with real rosters, with ratings estimated by the game. ${D.picks.length} players were drafted.`, { k: 'draft' });
  },
  // preseason cut-down to 53 (practice squad keeps a few young guys)
  cutdown() {
    for (const t of this.teams()) { if (t.id === FR.U.user.team) continue; const R = FR.roster(t.id).sort((a, b) => this.pv(a, t) - this.pv(b, t)); let n = R.length; for (const p of R) { if (n <= 53) break; this.release(t, p, true); n--; } }
    // too few: sign minimum guys
    for (const t of this.teams()) { const D = FR.depth(t); for (const pos in FRD.NROSTER) { let have = (D[pos] || []).length; while (have < FRD.NROSTER[pos]) { const fa = this.fa().filter((p) => p.pos === pos).sort((a, b) => b.ovr - a.ovr)[0] || FR.add(FR.genPlayer({ pos, ovr: 58, age: 24, team: 'FA' })); this.sign(t, fa, 0.885 * FR.cap() / FRD.CAP0 + 0.3, 1, true); have++; } } }
  },
  // drafted & rolled-over: picks for the year after next
  rollPicks() { const y = FR.U.year + 3; for (const t of this.teams()) { t.picks = t.picks.filter((k) => k.y > FR.U.year); for (let r = 1; r <= 7; r++) t.picks.push({ y, r, from: t.abbr }); } },
};
