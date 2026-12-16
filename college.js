'use strict';
// =====================================================================
//  STAGE 2 — COLLEGE (Road to Glory college career)
//  Depth chart & coach trust → playing time, 12-game schedule, conference title,
//  12-team CFP or bowls, awards/Heisman, NIL, redshirt, transfer portal, draft decision.
// =====================================================================
const COLLEGE = {
  get C() { return CAREER.C; },
  tab: 'home',
  team(C) { return COLLEGE_BY[C.col.abbr]; },
  tr(C, abbr) { return C.league.teams[abbr]; },
  yearName(C) { return (C.col.rsYear ? 'RS ' : '') + (YEAR_NAMES[C.col.year] || 'Grad'); },

  // ---------------- entering college ----------------
  begin(C) {
    const s = COLLEGE_BY[C.signed.abbr] || COLLEGE_BY.MIZ;
    C.hsStats = C.stats; C.hsSeason = C.startAt === 'college' ? null : { w: C.season.w, l: C.season.l, champion: C.season.champion };
    C.level = 'college'; C.calYear = C.hs && C.hs.grad ? C.hs.grad : 2027;
    C.col = { abbr: s.abbr, year: 1, seasons: 0, rsUsed: false, rsYear: false, depth: 'Backup', chem: 50, nil: 0, roommate: (C.college && C.college.roommate) || U.pick(FIRST) + ' ' + U.pick(LAST),
      captain: false, injured: 0, inelig: 0, heismanHype: 0, draftBuzz: 0, history: [], awards: [], career: {}, walkOn: !!C.signed.walkOn, transfers: 0 };
    C.life.coachTrust = C.signed.walkOn ? 38 : 45; C.life.brand = Math.round(C.life.brand * 0.6); C.life.energy = 85;
    C.plan = { train: 6, film: 4, study: 5, brand: 3, team: 3, rest: 3 }; C.player.sp += 6; C.story.queue = []; C.news = [];
    this.newLeague(C); this.newSeason(C);
    C.story.queue.push('col_arrive', 'col_camp');
    SAVE.autosave(C); this.hub('home');
  },
  newLeague(C) {
    C.league = { teams: {} };
    for (const t of COLLEGES) C.league.teams[t.abbr] = { r: Math.round(58 + t.p * 4.5 + U.rand(-3, 3)), w: 0, l: 0, cw: 0, cl: 0 };
  },
  newSeason(C) {
    const me = this.team(C), L = C.league.teams;
    for (const t of COLLEGES) { const T = L[t.abbr]; T.r = U.clamp(Math.round(T.r * 0.6 + (58 + t.p * 4.5) * 0.4 + U.rand(-3, 3)), 55, 92); T.w = T.l = T.cw = T.cl = 0; }
    // schedule: 9 conference games + 3 non-conference (12 for independents)
    const conf = me.conf;
    const confOpp = COLLEGES.filter((t) => t.conf === conf && t.abbr !== me.abbr && conf !== 'IND');
    for (let i = confOpp.length - 1; i > 0; i--) { const j = U.randi(0, i); [confOpp[i], confOpp[j]] = [confOpp[j], confOpp[i]]; }
    const confG = confOpp.slice(0, Math.min(9, confOpp.length));
    const pool = COLLEGES.filter((t) => t.conf !== conf && t.abbr !== me.abbr);
    const nc = []; const need = 12 - confG.length;
    const cupcake = pool.filter((t) => t.p <= Math.max(1, me.p - 2)); if (cupcake.length) nc.push(U.pick(cupcake));
    while (nc.length < need) { const t = U.pick(pool); if (!nc.includes(t)) nc.push(t); }
    const games = [...nc.map((t) => ({ o: t.abbr, conf: false })), ...confG.map((t) => ({ o: t.abbr, conf: true }))];
    let home = U.chance(0.5);
    games.forEach((g, i) => { g.home = home; home = !home; g.t = 'reg'; g.label = 'Week ' + (i + 1); g.res = null; });
    C.season = { year: C.calYear, gi: 0, schedule: games, w: 0, l: 0, cw: 0, cl: 0, over: false, grades: [], gradeAvg: 0, post: null, champion: false, confChamp: false, redshirt: false, gp: 0,
      inc: Math.round(61 + me.p * 3.3 + U.rand(-2, 2) - (C.col.seasons ? 1 : 0)), heis: HEISMAN_NAMES.slice().sort(() => Math.random() - 0.5).slice(0, 5).map((n) => ({ n, b: U.rand(66, 80) })) };
    C.stats = { season: {}, games: [] }; C.week = {};
    this.depthEval(C, true);
    { // preseason position battle
      const ovr = CAREER.ovr(C), gap = C.col.gap, pos = C.player.pos;
      if (pos === 'K') { /* kickers just compete on the depth chart */ }
      else if (C.col.walkOn) BATTLE.start(C, { tag: 'Scholarship ' + pos, ovr: Math.round(s0(C)) + Math.max(0, me.p - 3), pts: U.clamp(-24 - Math.max(0, me.p - 3) * 4 + gap * 1.2, -65, -12), weeks: 6, for: 'Scholarship' });
      else if (C.col.pending5) BATTLE.start(C, { tag: '5★ Freshman', ovr: ovr + U.randi(-1, 4), pts: Math.min(10, gap * 3), weeks: 4 });
      else if (C.col.newTransfer || Math.abs(gap) <= 8) BATTLE.start(C, { tag: C.col.newTransfer ? 'Incumbent' : U.pick(['Incumbent', 'Returning starter', 'Juco transfer', 'Portal transfer']), ovr: Math.round(s0(C)), pts: U.clamp(gap * 4 - (C.col.year === 1 ? 6 : 0), -45, 35), weeks: 4 });
      C.col.pending5 = false; C.col.newTransfer = false;
      function s0(C) { return C.season.inc; }
    }
    this.depthEval(C, true); // depth with the camp battle in place
    NIL.season(C);
    C.phase = 'col-season';
  },
  // how much harder it is to climb the depth chart: true freshmen and walk-ons at big programs start well behind
  climb(C) {
    const p = this.team(C).p, big = Math.max(0, p - 3), c = C.col;
    // reprising a real first-stringer on his own team: the job is his to lose
    if (C.reprise && C.reprise.st && C.reprise.keep && C.reprise.team === c.abbr) return -6;
    let t = 0;
    if (c.year === 1 && !c.rsYear) t += 1 + big * 1.2;            // true freshman: SEC/Big Ten powerhouse ≈ −4.6
    else if (c.year === 1 || c.year === 2) t += big * 0.5;           // redshirt freshman / sophomore
    if (c.walkOn) t += 3 + big * 1.6;                                // walk-on: powerhouse ≈ −7.8 more
    if (c.newTransfer || (C.season && C.season.gi === 0 && c.transfers && c.seasons === 0)) t += 1;
    return t;
  },
  depthEval(C, quiet) {
    const s = C.season, ovr = CAREER.ovr(C);
    const eff = ovr + (C.life.coachTrust - 50) * 0.12 + ((C.col.chem || 50) - 50) * 0.04 + (C.col.captain ? 1.5 : 0) - this.climb(C);
    const diff = Math.round((eff - s.inc) * 10) / 10;
    const old = C.col.depth;
    const bd = BATTLE.depth(C, diff); C.col.rank = DEPTH.rank(C, diff, bd); C.col.depth = DEPTH.depthOf(C, C.col.rank);
    C.col.gap = diff;
    if (!quiet && old !== C.col.depth) CAREER.release(C.col.depth === 'Starter' ? `${C.player.first} ${C.player.last} named starting ${C.player.pos}` : `Depth chart shake-up at ${C.player.pos}`, C.col.depth === 'Starter' ? `${COLLEGE.team(C).name} released its updated depth chart, listing ${C.player.last} as the No. 1 ${C.player.pos}.` : `${C.player.last} is listed as ${C.col.depth.toLowerCase()} on this week's depth chart.`, null, 'team');
    if (false) CAREER.news(C.col.depth === 'Starter' ? `<b>DEPTH CHART:</b> You've been named the starting ${C.player.pos}!` : `<b>DEPTH CHART:</b> You are now ${C.col.depth.toLowerCase()} at ${C.player.pos}.`);
    return diff;
  },

  // ---------------- match context ----------------
  gameCtx(C, gi) {
    const g = C.season.schedule[gi], me = this.team(C), O = COLLEGE_BY[g.o];
    let role = C.col.depth === 'Starter' ? 'starter' : 'backup';
    if (C.season.redshirt && C.season.gp >= 4) role = 'redshirt-out';
    if (C.col.injured > 0 || C.col.inelig > 0) role = 'out';
    const rk = (a) => { const i = this.poll(C).indexOf(a); return i >= 0 && i < 25 ? '#' + (i + 1) + ' ' : ''; };
    return { us: { abbr: me.abbr, name: me.name, mascot: me.mascot, c1: me.c1, c2: me.c2, r: this.tr(C, me.abbr).r }, them: { abbr: O.abbr, name: O.name, mascot: O.mascot, c1: O.c1, c2: O.c2, r: this.tr(C, O.abbr).r },
      home: g.home, label: g.label + (isRival(me.abbr, O.abbr) ? ' · Rivalry' : ''), po: g.t !== 'reg', rival: isRival(me.abbr, O.abbr), homeP: (g.home ? me : O).p, level: 'college', qlen: 900, kickFrom: 35, tb: 25, role, rk };
  },

  // ---------------- rankings ----------------
  rec(C, abbr) { if (abbr === C.col.abbr) return { w: C.season.w, l: C.season.l, cw: C.season.cw, cl: C.season.cl, r: this.tr(C, abbr).r }; return this.tr(C, abbr); },
  pollScore(C, abbr) {
    const t = COLLEGE_BY[abbr], R = this.rec(C, abbr), gp = R.w + R.l;
    // AP voters have memory: last week's ranking carries over, and ranked wins + margin move you up
    const prev = (C.season.lastPoll || []).indexOf(abbr), inertia = prev >= 0 ? (25 - prev) * 1.6 : 0;
    const mine = abbr === C.col.abbr ? (C.season.qw || 0) * 4 + (C.season.marg || 0) * 0.05 : 0;
    return inertia + mine + (R.w - R.l) * 5.5 + R.r * (gp ? 0.85 : 1.1) + R.cw * 0.6 + (['SEC', 'B1G', 'B12', 'ACC', 'IND'].includes(t.conf) ? 3 : 0) - (t.conf === 'FCS' ? 25 : t.conf === 'G5' ? 4 : 0) + (abbr === C.col.abbr && C.season.confChamp ? 6 : 0) + ((C.season.champs || {})[abbr] ? 6 : 0);
  },
  poll(C) {
    if (C._pollKey === C.season.gi + ':' + C.season.w + ':' + C.season.l + ':' + (C.season.post || '')) return C._poll;
    const p = COLLEGES.map((t) => t.abbr).sort((a, b) => this.pollScore(C, b) - this.pollScore(C, a));
    // a team that won can't fall below a team ranked behind it that lost or was idle-equal: undefeated winners hold their spot
    const prev = C.season.lastPoll || [], me = C.col.abbr, pi = prev.indexOf(me);
    if (pi >= 0 && C.season.lastW != null && C.season.w > C.season.lastW && C.season.l === C.season.lastL) {
      const ni = p.indexOf(me); if (ni > pi) { p.splice(ni, 1); p.splice(pi, 0, me); }
    }
    if (C.season.pollKey !== C.season.gi) { C.season.lastPoll = p.slice(0, 25); C.season.pollKey = C.season.gi; C.season.lastW = C.season.w; C.season.lastL = C.season.l; }
    Object.defineProperty(C, '_poll', { value: p, writable: true, enumerable: false, configurable: true });
    Object.defineProperty(C, '_pollKey', { value: C.season.gi + ':' + C.season.w + ':' + C.season.l + ':' + (C.season.post || ''), writable: true, enumerable: false, configurable: true });
    return p;
  },
  rank(C, abbr) { const i = this.poll(C).indexOf(abbr); return i >= 0 && i < 25 ? i + 1 : null; },
  rkTxt(C, abbr) { const r = this.rank(C, abbr); return r ? '#' + r + ' ' : ''; },
  standings(C, conf) {
    return COLLEGES.filter((t) => t.conf === conf).map((t) => ({ t, R: this.rec(C, t.abbr) }))
      .sort((a, b) => (b.R.cw - b.R.cl) - (a.R.cw - a.R.cl) || (b.R.w - a.R.w) || (b.R.r - a.R.r));
  },
  winP(ra, rb, homeA) { return U.sig((ra - rb + (homeA ? 2.5 : -2.5)) / 6); },
  simLeagueWeek(C, exclude, confWeek) {
    const L = C.league.teams, ids = COLLEGES.map((t) => t.abbr).filter((a) => !exclude.includes(a));
    const pairs = [];
    if (confWeek) {
      const byC = {}; for (const a of ids) { const c = COLLEGE_BY[a].conf; (byC[c] = byC[c] || []).push(a); }
      const left = [];
      for (const c in byC) { const arr = byC[c].sort(() => Math.random() - 0.5); while (arr.length >= 2 && c !== 'IND') pairs.push([arr.pop(), arr.pop(), true]); left.push(...arr); }
      left.sort(() => Math.random() - 0.5); while (left.length >= 2) pairs.push([left.pop(), left.pop(), false]);
    } else { const arr = ids.sort(() => Math.random() - 0.5); while (arr.length >= 2) pairs.push([arr.pop(), arr.pop(), false]); }
    for (const [a, b, cg] of pairs) {
      // played out play by play in the shared league database when it is loaded
      const home = U.chance(0.5), r = typeof LEAGUE !== 'undefined' && LEAGUE.ready(C) ? LEAGUE.sim('C' + (home ? a : b), 'C' + (home ? b : a)) : null;
      const aw = r ? (home ? r[0] > r[1] : r[1] > r[0]) : U.chance(this.winP(L[a].r, L[b].r, U.chance(0.5)));
      const W = aw ? L[a] : L[b], Lo = aw ? L[b] : L[a]; W.w++; Lo.l++;
      if (cg && COLLEGE_BY[a].conf === COLLEGE_BY[b].conf) { W.cw++; Lo.cl++; }
    }
    if (typeof LEAGUE !== 'undefined') LEAGUE.week(C);
  },

  // ---------------- story scenes ----------------
  scene(id) {
    const C = this.C; if (!C || !C.col) return null; const me = this.team(C), P = C.player;
    const S = {
      col_arrive: { t: 'SUMMER WORKOUTS · ' + me.name.toUpperCase(), b: `June ${C.calYear}. 6 a.m. lifts, 7-on-7 in the afternoon, film at night. Your roommate ${C.col.roommate} is already asleep when you get back. The ${me.mascot} strength coach pulls you aside: "Everybody here was the best player on their high school team. Show me why you're different."`, c: [{ t: '"Yes sir."', fx: () => { } }] },
      col_camp: (() => {
        const d = C.col.depth, gap = C.col.gap;
        if (d === 'Starter') return { t: 'FALL CAMP · DEPTH CHART', b: `Coach posts the depth chart. Your name is at the top: <b>${P.pos}1</b>. "${P.first}, the job is yours. Keep it."`, c: [{ t: 'Keep it', fx: () => { C.life.coachTrust += 3; } }] };
        const c = [{ t: 'Fight for snaps', fx: () => { C.life.coachTrust += 2; } }];
        if (!C.col.rsUsed) c.unshift({ t: 'Redshirt (max 4 games, keep a year of eligibility)', fx: () => { C.season.redshirt = true; C.col.rsUsed = true; CAREER.news('You will redshirt this season (up to 4 games).'); } });
        return { t: 'FALL CAMP · DEPTH CHART', b: `You're listed as <b>${d.toLowerCase()}</b> at ${P.pos} — ${Math.abs(gap).toFixed(1)} points behind the starter on the staff's grade sheet. Backups get rotation snaps and garbage time. Coach trust, chemistry and OVR move you up.`, c };
      })(),
      col_newyear: { t: 'SPRING BALL · ' + (YEAR_NAMES[C.col.year] || '').toUpperCase() + ' YEAR', b: `A new season at ${me.name}. Last year's seniors are gone and the staff re-evaluates every position. What's your goal this year?`, c: [
        { t: 'Win the conference', fx: () => { C.life.coachTrust += 5; } }, { t: 'All-American / national awards', fx: () => { C.life.brand += 6; C.col.heismanHype += 2; } }, { t: 'Become a leader in the locker room', fx: () => { C.col.chem = Math.min(100, C.col.chem + 8); } }] },
      col_transfer: { t: 'NEW CAMPUS', b: `You arrive at ${me.name} as a transfer. New playbook, new teammates, new coaches who haven't seen you play in person yet.`, c: [{ t: 'Earn it all over again', fx: () => { } }] },
    };
    return S[id] || null;
  },

  // ---------------- hub ----------------
  route() { const C = this.C; if (C.phase === 'col-offseason') return this.review(); if (C.phase === 'stage3-pending') return this.stage3(); this.hub(); },
  hub(tab) {
    if (typeof LEAGUE !== 'undefined' && this.C && !LEAGUE.ready(this.C)) LEAGUE.load(this.C).catch(() => { });
    const C = this.C; this.tab = tab || this.tab || 'home'; NIL.ensure(C);
    if (C.phase === 'col-offseason') return this.review();
    if (C.phase === 'stage3-pending') return this.stage3();
    if (C.phase === 'col-season' && !C.season.styleSet && C.season.gi === 0 && !C.currentMatch) return CAREER.seasonStyle(C, () => this.hub(tab));
    const P = C.player, me = this.team(C), ovr = CAREER.ovr(C), rk = this.rank(C, me.abbr);
    const tabs = [['home', 'HOME'], ['player', 'MY PLAYER'], ['team', 'TEAM & POLL'], ['plan', 'PLAN'], ['nil', 'NIL & MONEY'], ['staff', 'YOUR TEAM'], ['sched', 'SCHEDULE'], ['stats', 'STATS'], ['mates', 'TEAM STATS'], ['league', 'LEAGUE STATS'], ['races', 'AWARD RACES'], ['awards', 'AWARDS & DRAFT'], ['save', 'SETTINGS']];
    UI.render(`<div class="hub">
      <header class="hub-head" style="--tc:${me.c1};--tc2:${me.c2}">
        <div class="pc-port">${APPEAR.player(P.ap != null ? P.ap : (P.ap = APPEAR.seedFor(P.first, P.last)), { c1: me.c1, c2: me.c2, num: P.num, w: P.weight, hin: APPEAR.hinOf(P.height), pos: P.pos, name: P.last, size: 92 })}</div>
        <div class="pc-main"><div class="pc-name"><span class="hub-logo">${BRANDING.logo(Object.assign({ lg: 'college' }, me), 40)}</span>${U.esc(P.first)} <b>${U.esc(P.last)}</b></div>
          <div class="pc-sub">${P.pos} · ${CAREER.arch(C).name} · ${this.yearName(C)} · ${rk ? '#' + rk + ' ' : ''}${me.name} ${me.mascot} · ${CONF_NAMES[me.conf]} · ${C.calYear} season</div></div>
        <div class="pc-stats"><div><small>OVR</small><b>${ovr}</b></div><div><small>DEPTH</small><b>${DEPTH.label(C, C.col.rank || (C.col.depth === 'Starter' ? 1 : C.col.depth === 'Backup' ? 2 : 3))}</b></div><div><small>TRUST</small><b>${Math.round(C.life.coachTrust)}</b></div><div><small>RECORD</small><b>${C.season.w}-${C.season.l}</b></div><div><small>BANK</small><b class="${(C.col.cash || 0) < 0 ? 'dn' : ''}">${NIL.fmt(C.col.cash)}</b></div></div>
      </header>
      <nav class="tabs">${tabs.map(([k, n]) => `<button class="${this.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</nav>
      <main id="hubBody">${(this['tab_' + this.tab] || CAREER['tab_' + this.tab]).call(this['tab_' + this.tab] ? this : CAREER)}</main></div>`);
    UI.app().onclick = (e) => this.click(e);
    CAREER.showStory(() => { });
  },
  money(v) { v = v || 0; return v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 1000 ? '$' + Math.round(v / 1000) + 'K' : '$' + v; },
  click(e) {
    const b = e.target.closest('button,[data-act],th[data-ls]'); if (!b) return; const C = this.C, d = b.dataset;
    if (d.ls) return LSTATS.click(b);
    if (d.tab) return this.hub(d.tab);
    if ((d.act === 'cplay' || d.act === 'csim') && BATTLE.pending(C)) return BATTLE.compete(C, () => d.act === 'cplay' ? this.play(false) : this.sim());
    if (d.act === 'cplay') return this.play(false);
    if (d.act === 'cresume') return this.play(true);
    if (d.act === 'csim') return this.sim();
    if (d.act === 'portal') return this.portal();
    if (d.nilacc) { NIL.accept(C, d.nilacc); return this.hub('nil'); }
    if (d.cbuy) { NIL.buy(C, d.cbuy); return this.hub('nil'); }
    if (d.cjob) { C.col.job = d.cjob; SAVE.autosave(C); return this.hub('nil'); }
    if (d.act === 'declare') return this.declare();
    if (d.act === 'return') return this.nextYear();
    return CAREER.hubClick(e);
  },
  tab_home() {
    const C = this.C, s = C.season, me = this.team(C);
    const g = s.schedule[s.gi], O = COLLEGE_BY[g.o];
    const inProg = C.currentMatch && C.currentMatch.gi === s.gi && C.currentMatch.level === 'college';
    const role = this.gameCtx(C, s.gi).role;
    const roleTxt = { starter: 'You start this game', backup: 'Backup: rotation snaps + garbage time', 'redshirt-out': 'Redshirt: you have used your 4 games', out: C.col.injured ? 'Injured: you will miss this game' : 'Academically ineligible this week' }[role];
    const hei = this.heisman(C);
    const p = this.poll(C);
    return `<div class="grid2"><div class="card hero matchup"><div class="kicker">${U.esc(g.label)} · ${g.conf ? CONF_NAMES[me.conf] + ' game' : g.t === 'reg' ? 'Non-conference' : 'Postseason'}</div>
        <div class="mu"><div class="mu-t" style="--tc:${me.c1}"><b>${this.rkTxt(C, me.abbr)}${me.abbr}</b><span>${me.name} ${me.mascot} · ${s.w}-${s.l}</span></div><div class="mu-vs">${g.home ? 'VS' : '@'}</div><div class="mu-t" style="--tc:${O.c1}"><b>${this.rkTxt(C, O.abbr)}${O.abbr}</b><span>${O.name} ${O.mascot} · ${this.rec(C, O.abbr).w}-${this.rec(C, O.abbr).l}</span></div></div>
        <p class="dim">${roleTxt} · Team ratings ${this.tr(C, me.abbr).r} vs ${this.tr(C, O.abbr).r}</p>
        <div class="row">${inProg ? `<button class="btn big" data-act="cresume">RESUME GAME<small>${C.currentMatch.score.us}-${C.currentMatch.score.them}</small></button>` : (g.play === false ? `<button class="btn big" data-act="csim">SIM WEEK<small>Not one of your 5</small></button><button class="btn ghost" data-act="cplay">Play anyway</button>` : `<button class="btn big" data-act="cplay">PLAY GAME</button><button class="btn ghost" data-act="csim">Sim game</button>`)}<button class="btn ghost" data-tab="plan">Weekly plan</button>${C.week.drill ? '' : '<button class="btn ghost" data-act="drill">Extra reps (drill)</button>'}</div></div>
      ${BATTLE.card(C)}<div class="card"><h4>DEPTH CHART · ${C.player.pos}</h4><p><b>${DEPTH.label(C, C.col.rank || 1)} · ${C.col.depth}</b> · grade gap ${C.col.gap >= 0 ? '+' : ''}${C.col.gap}${s.redshirt ? ` · Redshirt (${s.gp}/4 games)` : ''}</p>${CAREER.meters()}</div>
      <div class="card"><h4>AP TOP 10</h4><div class="mini-list">${p.slice(0, 10).map((a, i) => { const t = COLLEGE_BY[a], R = this.rec(C, a); return `<div class="ml poll ${a === me.abbr ? 'me' : ''}"><i style="background:${t.c1}"></i><b>${i + 1}. ${t.name}</b><span>${R.w}-${R.l}</span></div>`; }).join('')}</div></div>
      <div class="card"><h4>HEISMAN WATCH</h4><div class="mini-list">${hei.slice(0, 5).map((h, i) => `<div class="ml poll ${h.me ? 'me' : ''}"><i style="background:${h.me ? me.c1 : '#555'}"></i><b>${i + 1}. ${U.esc(h.n)}</b><span>${h.sc.toFixed(0)}</span></div>`).join('')}</div></div>
      <div class="card newsfeed"><h4>NEWS & PRESS</h4><div class="news">${CAREER.newsHTML(8)}</div></div></div>`;
  },
  tab_nil() { return NIL.tab(this.C); },
  tab_staff() { return STAFF.tab(this.C); },
  tab_team() {
    const C = this.C, me = this.team(C), p = this.poll(C);
    const st = me.conf !== 'IND' ? this.standings(C, me.conf) : [];
    return `<div class="grid2"><div class="card"><h4>${CONF_NAMES[me.conf].toUpperCase()} STANDINGS</h4>${st.length ? `<div class="rtable">${st.map(({ t, R }, i) => `<div class="rr st ${t.abbr === me.abbr ? 'me' : ''}"><span><i style="background:${t.c1};border-color:${t.c2}"></i><b>${i + 1}. ${t.name}</b></span><span>${R.cw}-${R.cl} conf</span><span>${R.w}-${R.l}</span></div>`).join('')}</div>` : '<p class="dim">Independent — no conference standings.</p>'}</div>
      <div class="card"><h4>AP TOP 25</h4><div class="mini-list">${p.slice(0, 25).map((a, i) => { const t = COLLEGE_BY[a], R = this.rec(C, a); return `<div class="ml poll ${a === me.abbr ? 'me' : ''}"><i style="background:${t.c1}"></i><b>${i + 1}. ${t.name}</b><span>${R.w}-${R.l}</span></div>`; }).join('')}</div></div></div>`;
  },
  tab_sched() {
    const C = this.C, s = C.season;
    return `<div class="card"><h4>${C.calYear} ${this.team(C).name.toUpperCase()} SCHEDULE</h4><div class="sched">${s.schedule.map((g, i) => { const O = COLLEGE_BY[g.o]; return `<div class="sg ${i === s.gi && !s.over ? 'cur' : ''}"><span>${U.esc(g.label)}${g.conf ? ' · conf' : ''}</span><b>${g.home ? 'vs' : '@'} ${O.name}</b><span>${g.res ? `<em class="${g.res.w ? 'w' : 'l'}">${g.res.w ? 'W' : 'L'} ${g.res.us}-${g.res.them}</em>${g.res.grade != null ? ' · grade ' + g.res.grade : ' · DNP'}` : ''}</span></div>`; }).join('')}</div></div>`;
  },
  tab_stats() {
    const C = this.C, pos = C.player.pos;
    return `<div class="card"><h4>${C.calYear} SEASON</h4><p class="statline">${CAREER.statLine(pos, C.stats.season) || '—'}</p>
      <h4>COLLEGE CAREER</h4><div class="sched">${C.col.history.map((h) => `<div class="sg"><span>${h.year} · ${h.school} · ${h.cls}</span><b>${h.w}-${h.l}${h.note ? ' · ' + h.note : ''}</b><span>${CAREER.statLine(pos, h.st)}</span></div>`).join('') || '<div class="dim">First season in progress.</div>'}</div>
      <h4>HIGH SCHOOL (CBC)</h4><p class="dim">${C.hsSeason ? C.hsSeason.w + '-' + C.hsSeason.l + (C.hsSeason.champion ? ' · State champions' : '') + ' · ' + CAREER.statLine(pos, C.hsStats.season) : ''}</p>
      <h4>GAME LOG</h4><div class="sched">${C.stats.games.map((g) => `<div class="sg"><span>${U.esc(g.label)}</span><b>${g.opp} · ${g.w ? 'W' : 'L'} ${g.us}-${g.them}</b><span>${g.grade != null ? CAREER.statLine(pos, g.st) + ' · grade ' + g.grade : 'Did not play'}</span></div>`).join('') || '<div class="dim">—</div>'}</div></div>`;
  },
  tab_awards() {
    const C = this.C, dp = this.draftProj(C);
    return `<div class="grid2"><div class="card"><h4>AWARDS & HONORS</h4><div class="news">${C.col.awards.map((a) => `<div>🏆 ${U.esc(a)}</div>`).join('') || '<div class="dim">None yet.</div>'}</div></div>
      <div class="card"><h4>NFL DRAFT PROJECTION</h4><p class="dim">${this.eligibleDraft(C) ? 'Draft-eligible after this season.' : 'Draft-eligible after your 3rd college season.'}</p>${this.draftCard(C, false)}</div></div>`;
  },

  // ---------------- weekly loop ----------------
  play(resume) {
    const C = this.C; const go = () => MATCH.start(C, C.season.gi, resume, (M) => this.postGame(M));
    if (C.story.queue.length) CAREER.showStory(go); else go();
  },
  sim() { const C = this.C; const go = () => { const M = MATCH.simWhole(C, C.season.gi); M.stats = CAREER.paceStats(C, M.stats); M.simmed = true; C.currentMatch = null; this.postGame(M); }; if (C.story.queue.length) CAREER.showStory(go); else go(); },
  processWeek(grade) {
    const C = this.C, p = C.plan, L = C.life, lines = [];
    const sp = Math.round(p.train * 0.3 + p.film * 0.1); C.player.sp += sp;
    L.energy += -p.train * 1.3 - 10 + p.rest * 5 + 12; L.gpa += (p.study - 5) * 0.025; L.brand += p.brand * 0.7 - 1.2;
    C.col.chem = U.clamp(C.col.chem + (p.team - 3) * 1.2, 0, 100); L.coachTrust += p.team * 0.25 + (grade != null ? (grade - 66) / 6 : 0.8);
    C.week.filmBoost = Math.round(p.film * 0.8);
    if (p.film === 0) { L.coachTrust -= 5; lines.push('<b>Film:</b> you never showed up to the film room. Coach Trust −5'); } else if (p.film <= 1) { L.coachTrust -= 2; lines.push('Your position coach wants more film hours. Coach Trust −2'); }
    lines.push(...NIL.week(C, grade));
    if (L.energy < 35) lines.push('You are running on fumes. More rest hours.');
    if (L.gpa < 2.0 && !C.col.inelig) { C.col.inelig = 1; lines.push('<b>Academic eligibility:</b> GPA below 2.0 — you are ineligible next game.'); }
    CAREER.clampLife();
    for (const l of lines) CAREER.news(l);
    return { lines, sp };
  },
  postGame(M) {
    const C = this.C, s = C.season, g = s.schedule[s.gi], me = this.team(C), pos = C.player.pos;
    const win = M.score.us > M.score.them;
    const played = M.grades.length > 0 || Object.keys(M.stats).length > 0 || (M.role === 'starter');
    let grade = null;
    if (played) {
      const avg = M.grades.length ? M.grades.reduce((a, b) => a + b, 0) / M.grades.length : null, sg = CAREER.statGrade(pos, M.stats);
      grade = avg != null ? 0.62 * avg + 0.38 * sg : sg; if (M.role !== 'starter' && !M.grades.length) grade = 0.5 * sg + 0.5 * 62;
      grade = U.clamp(Math.round(grade + (win ? 3 : -2) + (g.t !== 'reg' && win ? 2 : 0)), 0, 100);
      s.grades.push(grade); s.gradeAvg = s.grades.reduce((a, b) => a + b, 0) / s.grades.length; s.gp++;
      for (const k in M.stats) { if (/Lng$|fgLong/.test(k)) C.stats.season[k] = Math.max(C.stats.season[k] || 0, M.stats[k]); else C.stats.season[k] = (C.stats.season[k] || 0) + M.stats[k]; }
      NIL.tickBoosts(C);
    }
    { const or = this.rank(C, g.o); if (win && or) s.qw = (s.qw || 0) + (or <= 10 ? 1.5 : 1); if (win) s.marg = (s.marg || 0) + U.clamp(M.score.us - M.score.them, 0, 28); }
    TEAMSTATS.game(C, M);
    if (win) s.w++; else s.l++;
    if (g.conf) { if (win) s.cw++; else s.cl++; }
    const L = C.league.teams, O = L[g.o]; if (win) O.l++; else O.w++; if (g.conf) { if (win) O.cl++; else O.cw++; }
    g.res = { w: win, us: M.score.us, them: M.score.them, grade };
    C.stats.games.push({ label: g.label, opp: g.o, w: win, us: M.score.us, them: M.score.them, st: M.stats, grade, sim: !!M.simmed });
    const sp = played ? Math.round(grade / 26) + (win && grade >= 75 ? 1 : 0) : 0; C.player.sp += sp;
    if (C.col.injured > 0) C.col.injured--; if (C.col.inelig > 0 && M.role === 'out') C.col.inelig = 0;
    const oldDepth = C.col.depth, oldRank = this.rank(C, me.abbr);
    const wk = this.processWeek(grade);
    if (typeof LEAGUE !== 'undefined') LEAGUE.recordUser(C, M, g.o, g.home !== false, g.t !== 'reg');
    if (g.t === 'reg') this.simLeagueWeek(C, [me.abbr, g.o], g.conf || s.gi >= 3); else if (typeof LEAGUE !== 'undefined') LEAGUE.week(C);
    BATTLE.week(C, played ? grade : null, C.week.drill);
    this.depthEval(C);
    s.gi++;
    let note = '';
    if (g.t !== 'reg') note = this.afterPostseason(C, g, win);
    if (s.gi >= s.schedule.length && !s.over) note = this.toPostseason(C) || note;
    if (!s.over) STORY.queue(C, 'col', U.chance(0.4) ? 2 : 1);
    C.week = { filmBoost: C.week.filmBoost }; C.currentMatch = null;
    if (s.over) this.finishSeason(C);
    SAVE.autosave(C);
    const newRank = this.rank(C, me.abbr);
    UI.render(`<div class="page post"><div class="kicker">${U.esc(g.label)} · FINAL${M.ot ? ' / OT' : ''}</div>
      <div class="final"><div class="mu-t" style="--tc:${me.c1}"><b>${me.abbr}</b><span>${M.score.us}</span></div><div class="mu-vs">${win ? 'WIN' : 'LOSS'}</div><div class="mu-t" style="--tc:${M.oppCol[0]}"><b>${M.oppAbbr}</b><span>${M.score.them}</span></div></div>
      <div class="grid2"><div class="card"><h4>YOUR GAME</h4><p class="statline">${played ? CAREER.statLine(pos, M.stats) || 'No stats' : 'Did not play (' + (M.role === 'out' ? 'unavailable' : M.role === 'redshirt-out' ? 'redshirt' : 'backup') + ')'}</p>
        ${played ? `<div class="grade-big">${CAREER.letter(grade)}<small>GAME GRADE ${grade}${M.grades.length ? ' · ' + M.grades.length + ' snaps played' : ' · simulated'}</small></div>` : ''}</div>
        <div class="card"><h4>PROGRAM UPDATE</h4><p>Record ${s.w}-${s.l}${me.conf !== 'IND' ? ' (' + s.cw + '-' + s.cl + ' ' + CONF_NAMES[me.conf] + ')' : ''}<br>AP rank: ${oldRank ? '#' + oldRank : 'NR'} → <b>${newRank ? '#' + newRank : 'NR'}</b><br>Depth: ${oldDepth} → <b>${C.col.depth}</b> (gap ${C.col.gap >= 0 ? '+' : ''}${C.col.gap})<br>Skill points +${sp} (+${wk.sp} practice)</p>
        ${note ? `<p class="gold"><b>${note}</b></p>` : ''}<div class="news">${wk.lines.map((l) => `<div>${l}</div>`).join('')}</div></div></div>
      <div class="row end"><button class="btn big" id="cont">CONTINUE</button></div></div>`);
    const OT = COLLEGE_BY[g.o];
    CAREER.release(`${this.rkTxt(C, me.abbr)}${me.name} ${win ? 'defeats' : 'falls to'} ${OT.name} ${Math.max(M.score.us, M.score.them)}-${Math.min(M.score.us, M.score.them)}`,
      played ? `${C.player.first} ${C.player.last} (${this.yearName(C)}, ${pos}) recorded ${CAREER.statLine(pos, M.stats) || 'limited stats'}. The ${me.mascot} are ${s.w}-${s.l}.` : `${C.player.last} did not see the field. The ${me.mascot} are ${s.w}-${s.l}.`, CUTSCENE.quote(grade, me.name + ' coach ' + (C.col.coach ? C.col.coach.hc : 'staff')));
    const nx = !s.over && s.schedule[s.gi] ? COLLEGE_BY[s.schedule[s.gi].o].name : null;
    document.getElementById('cont').onclick = () => { this.tab = 'home'; if (M.liveSnaps) CUTSCENE.coachMeeting(C, { grade, line: played ? CAREER.statLine(pos, M.stats) : '', next: nx }, () => this.route()); else this.route(); };
  },

  // ---------------- postseason ----------------
  addGame(C, o, label, t, home) { C.season.schedule.push({ o, home, t, conf: false, label, res: null }); },
  toPostseason(C) {
    const s = C.season, me = this.team(C);
    if (!s.post) {
      s.post = 'ccg-check';
      if (['SEC', 'B1G', 'B12', 'ACC', 'G5'].includes(me.conf)) {
        const st = this.standings(C, me.conf); const top2 = st.slice(0, 2).map((x) => x.t.abbr);
        // other conference champions (for poll bonus)
        s.champs = {};
        for (const cf of ['SEC', 'B1G', 'B12', 'ACC', 'G5']) { if (cf === me.conf) continue; const t2 = this.standings(C, cf).slice(0, 2).map((x) => x.t.abbr); const w = U.chance(this.winP(this.tr(C, t2[0]).r, this.tr(C, t2[1]).r, false)) ? t2[0] : t2[1]; s.champs[w] = true; const l = w === t2[0] ? t2[1] : t2[0]; this.tr(C, w).w++; this.tr(C, l).l++; }
        if (top2.includes(me.abbr)) { const opp = top2[0] === me.abbr ? top2[1] : top2[0]; s.post = 'ccg'; this.addGame(C, opp, CONF_NAMES[me.conf] + ' Championship', 'ccg', top2[0] === me.abbr); return 'You made the ' + CONF_NAMES[me.conf] + ' Championship Game!'; }
        const w = U.chance(this.winP(this.tr(C, top2[0]).r, this.tr(C, top2[1]).r, false)) ? top2[0] : top2[1]; s.champs[w] = true;
      }
    }
    return this.selection(C);
  },
  selection(C) {
    const s = C.season, me = this.team(C);
    s.post = 'selection';
    const p = this.poll(C); const seeds = p.slice(0, 12); const u = seeds.indexOf(me.abbr) + 1;
    if (u > 0) {
      s.cfp = { seeds, u, q: u <= 4 ? u : { 8: 1, 9: 1, 7: 2, 10: 2, 6: 3, 11: 3, 5: 4, 12: 4 }[u], round: u <= 4 ? 'QF' : 'R1' }; s.post = 'cfp';
      if (u >= 5) { this.addGame(C, seeds[17 - u - 1], 'CFP First Round', 'cfp', u <= 8); }
      else this.addGame(C, this.r1Winner(C, u), CFP_QF[u - 1] + ' · CFP Quarterfinal', 'cfp', false);
      return `College Football Playoff! You are the No. ${u} seed.`;
    }
    if (s.w >= 6) { const near = p.slice(15, 45).filter((a) => a !== me.abbr && COLLEGE_BY[a].conf !== me.conf); s.post = 'bowl'; this.addGame(C, U.pick(near.length ? near : p.slice(20, 40)), me.conf === 'FCS' ? 'FCS Playoffs' : U.pick(BOWLS), 'bowl', false); return 'Bowl eligible! You are headed to a bowl game.'; }
    s.over = true; return 'Season over — not bowl eligible.';
  },
  r1Pair(q) { return { 1: [8, 9], 2: [7, 10], 3: [6, 11], 4: [5, 12] }[q]; },
  simPair(C, a, b) { return U.chance(this.winP(this.tr(C, a).r, this.tr(C, b).r, false)) ? a : b; },
  r1Winner(C, q) { const s = C.season.cfp.seeds, [x, y] = this.r1Pair(q); return this.simPair(C, s[x - 1], s[y - 1]); },
  quadWinner(C, q) { const s = C.season.cfp.seeds; return this.simPair(C, s[q - 1], this.r1Winner(C, q)); },
  afterPostseason(C, g, win) {
    const s = C.season, me = this.team(C);
    if (g.t === 'ccg') { if (win) { s.confChamp = true; (s.champs = s.champs || {})[me.abbr] = true; } return this.selection(C) + (win ? ' · CONFERENCE CHAMPIONS!' : ''); }
    if (g.t === 'bowl') { s.over = true; s.bowl = { name: g.label, win }; return win ? g.label + ' champions!' : 'Season over.'; }
    if (g.t === 'cfp') {
      if (!win) { s.over = true; s.cfpExit = s.cfp.round; return 'Eliminated from the CFP.'; }
      const c = s.cfp;
      if (c.round === 'R1') { c.round = 'QF'; this.addGame(C, c.seeds[c.q - 1], CFP_QF[c.q - 1] + ' · CFP Quarterfinal', 'cfp', false); return 'On to the quarterfinals!'; }
      if (c.round === 'QF') { c.round = 'SF'; const oq = { 1: 4, 4: 1, 2: 3, 3: 2 }[c.q]; this.addGame(C, this.quadWinner(C, oq), CFP_SF[(c.q === 1 || c.q === 4) ? 0 : 1] + ' · CFP Semifinal', 'cfp', false); return 'Semifinals!'; }
      if (c.round === 'SF') { c.round = 'F'; const rest = [1, 2, 3, 4].filter((q) => q !== c.q && q !== { 1: 4, 4: 1, 2: 3, 3: 2 }[c.q]); this.addGame(C, this.simPair(C, this.quadWinner(C, rest[0]), this.quadWinner(C, rest[1])), 'CFP National Championship', 'cfp', false); return 'NATIONAL CHAMPIONSHIP GAME!'; }
      if (c.round === 'F') { s.over = true; s.champion = true; return 'NATIONAL CHAMPIONS!'; }
    }
    return '';
  },

  // ---------------- awards / season end ----------------
  heisman(C) {
    // the live Heisman race from the league database (same numbers as the leaderboards)
    if (typeof LEAGUE !== 'undefined' && LEAGUE.ready(C)) { const a = LEAGUE.AW_C[0]; return LEAGUE.race(a, 10).map((r) => ({ n: r.p.fn + ' ' + r.p.ln + ' (' + r.p.pos + ', ' + r.t.abbr + ')', me: !!r.p.me, sc: Math.round(r.sc), line: LEAGUE.line(r.p, r.s) })); }
    const s = C.season, me = this.team(C), gp = s.gi;
    const list = s.heis.map((h) => ({ n: h.n, sc: h.b + gp * 0.6 + Math.sin(gp + h.b) * 2 }));
    if (C.col.depth === 'Starter' && s.grades.length) {
      const skill = ['QB', 'HB', 'WR'].includes(C.player.pos) ? 0 : -14;
      list.push({ n: C.player.first + ' ' + C.player.last + ' (' + C.player.pos + ', ' + me.abbr + ')', me: true, sc: s.gradeAvg * 0.7 + s.w * 1.8 + (C.col.heismanHype || 0) + skill + Math.min(s.grades.length, 12) * 0.4 });
    }
    return list.sort((a, b) => b.sc - a.sc);
  },
  finishSeason(C) {
    const s = C.season, me = this.team(C), A = [], yr = C.calYear, avg = s.gradeAvg, gp = s.gp;
    if (s.champion) A.push(`${yr} National Champion (${me.name})`);
    if (s.confChamp) A.push(`${yr} ${CONF_NAMES[me.conf]} Champion`);
    if (s.bowl && s.bowl.win) A.push(`${yr} ${s.bowl.name} winner`);
    if (gp >= 6 && C.col.depth === 'Starter') {
      const h = this.heisman(C); const mi = h.findIndex((x) => x.me);
      if (mi === 0) A.push(`${yr} HEISMAN TROPHY`); else if (mi > 0 && mi < 4) A.push(`${yr} Heisman finalist (${U.ord(mi + 1)})`);
      // blend production (scaled to 13 games, vs typical national-award seasons) with game grades
      const st = C.stats.season || {}, q = (k) => (st[k] || 0) * 13 / Math.max(gp, 6), P = C.player.pos;
      const prod = P === 'QB' ? Math.max(q('passYds') / 4300, q('passTD') / 40) + q('rushYds') / 5000 - q('int') / 100
        : P === 'HB' ? (q('rushYds') + q('recYds') * 0.8) / 1900 + q('rushTD') / 90 : P === 'WR' || P === 'TE' ? q('recYds') / 1650 + q('recTD') / 90
        : P === 'DE' ? q('sacks') / 14 + q('tfl') / 120 : P === 'LB' ? q('tackles') / 135 + q('sacks') / 40 + q('ints') / 15 : P === 'CB' ? q('ints') / 7 + q('pd') / 25 : (avg - 60) / 30;
      const sc = prod * 0.6 + (avg - 70) / 20 * 0.4;
      const LW = typeof LEAGUE !== 'undefined' && LEAGUE.ready(C) ? LEAGUE.finalize(C) : null;
      if (LW) { for (const w of LW) if (w.me && w.id !== 'heisman') A.push(`${yr} ${w.award}`); }
      else if (sc >= 0.95 && U.chance(0.75)) A.push(`${yr} ${POS_AWARDS[C.player.pos]}`);
      if (sc >= 0.88) A.push(`${yr} First-Team All-American`); else if (sc >= 0.76) A.push(`${yr} Second-Team All-American`);
      if (sc >= 0.62) A.push(`${yr} First-Team All-${CONF_NAMES[me.conf]}`); else if (sc >= 0.5) A.push(`${yr} Second-Team All-${CONF_NAMES[me.conf]}`);
      if (C.col.year === 1 && sc >= 0.6) A.push(`${yr} Freshman All-American`);
    }
    C.col.awards.push(...A); s.newAwards = A;
    for (const a of A) if (/HEISMAN|Award|All-American/.test(a)) CAREER.release(`${C.player.first} ${C.player.last} earns ${a.replace(/^\d{4} /, '')}`, `${me.name}'s ${C.player.pos} closes the ${yr} season with ${CAREER.statLine(C.player.pos, C.stats.season)}.`, null, 'team');
    s.finalRank = this.rank(C, me.abbr);
    for (const k in C.stats.season) C.col.career[k] = /Lng$|fgLong/.test(k) ? Math.max(C.col.career[k] || 0, C.stats.season[k]) : (C.col.career[k] || 0) + C.stats.season[k];
    { const g = s.grades || []; const avg = g.length ? g.reduce((x, y) => x + y, 0) / g.length : null; const dp = this.draftProj(C); C.col.projHold = { score: dp.score, label: dp.label, year: yr }; if (avg != null) C.col.lastAvg = avg; }   // remembered across the offseason
    C.col.history.push({ year: yr, school: me.abbr, cls: this.yearName(C) + (s.redshirt && s.gp <= 4 ? ' (redshirt)' : ''), w: s.w, l: s.l, st: C.stats.season, note: s.champion ? 'National champs' : s.confChamp ? 'Conf champs' : s.finalRank ? 'Final #' + s.finalRank : '' });
    C.phase = 'col-offseason';
  },
  eligibleDraft(C) { return (C.col.seasons + 1) >= 3; },
  // 4 seasons of eligibility inside a 5-year window; a 5th season is available via redshirt or a one-time 5-in-5 waiver
  exhausted(C) { return C.col.seasons + 1 >= 5; },
  usedFour(C) { const keepsYear = C.season.redshirt && C.season.gp <= 4; return !keepsYear && C.col.year >= 4; },
  // Projection = talent + body of work. This season's grades blend with last season's average (weight 4 games), so the
  // offseason or a slow first week can't wipe out a good year. A projection earned last season only falls more than a
  // round if you're actually playing poorly now (season average under 64).
  draftProj(C) {
    const g = C.season.grades || [], n = g.length, cur = n ? g.reduce((a, b) => a + b, 0) / n : null, prev = C.col.lastAvg;
    const avgAll = cur != null && prev != null ? (cur * n + prev * 4) / (n + 4) : cur != null ? (n >= 3 ? cur : (cur * n + 68 * (3 - n)) / 3) : prev != null ? prev : 60;
    const aw = C.col.awards.filter((a) => /All-American|HEISMAN|Award/.test(a)).length;
    let score = CAREER.ovr(C) + (avgAll - 70) * 0.25 + (C.col.draftBuzz || 0) * 0.4 + aw * 1.5 + (C.col.depth === 'Starter' ? 1 : -3) + (this.team(C).p <= 2 ? -2.5 : 0);
    const H = C.col.projHold; if (H && !(cur != null && n >= 3 && cur < 64)) score = Math.max(score, H.score - 2.5);
    const label = score >= 88 ? 'RD 1' : score >= 85 ? 'RD 2' : score >= 82 ? 'RD 3' : score >= 79 ? 'RD 4' : score >= 76 ? 'RD 5' : score >= 73 ? 'RD 6' : score >= 70 ? 'RD 7' : 'UDFA';
    return { score, label };
  },
  // projected pick + estimated rookie-scale contract (4-year totals, rough current-scale estimates)
  draftValue(C, scoreAdj) {
    const score = this.draftProj(C).score + (scoreAdj || 0);
    let pick = score >= 88 ? 1 + (93 - score) / 5 * 31 : 32 + (88 - score) / 3 * 32;
    pick = Math.round(U.clamp(pick, 1, 270));
    if (pick > 257) { const y = C.calYear + 1; return { pick: null, label: 'Undrafted FA', range: 'Priority free agent', total: NFLM.minSalary(y, 0) + NFLM.minSalary(y + 1, 1) + NFLM.minSalary(y + 2, 2), bonus: 0.03, guar: 0.05, round: 'UDFA', posRank: null }; }
    const round = Math.min(7, Math.ceil(pick / 32)), inRd = pick - (round - 1) * 32;
    const T = [[1, 48], [10, 27], [32, 14], [64, 7.6], [100, 5.8], [140, 4.9], [180, 4.45], [220, 4.25], [257, 4.1]];
    const B = [[1, 0.64], [32, 0.5], [64, 0.3], [100, 0.18], [150, 0.08], [257, 0.03]];
    const interp = (tab, x) => { for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i]; return Math.exp(Math.log(y0) + (Math.log(y1) - Math.log(y0)) * (x - x0) / (x1 - x0)); } return tab[tab.length - 1][1]; };
    const rd = NFLM.rookieDeal(pick, C.calYear + 1), total = rd.total, bonus = rd.bonus; void interp; void T; void B;
    const spread = Math.round(6 + Math.max(0, 85 - score) * 1.5);
    const lo = Math.max(1, pick - spread), hi = Math.min(257, pick + spread);
    const per = { QB: 14, HB: 11, WR: 6, DE: 7, LB: 9, CB: 7, K: 80 }[C.player.pos] || 10;
    return { pick, round, label: 'Round ' + round + ' (pick ~' + pick + ')', range: 'Picks ' + lo + '–' + hi, total, bonus, guar: pick <= 32 ? 1 : pick <= 64 ? 0.6 : 0.25, posRank: Math.max(1, Math.round(pick / per)), inRd };
  },
  money2(m) { return m >= 1 ? '$' + m.toFixed(m >= 10 ? 0 : 1) + 'M' : '$' + Math.round(m * 1000) + 'K'; },
  draftCard(C, withStay) {
    const v = this.draftValue(C), P = C.player;
    const stay = withStay && !this.exhausted(C) ? this.draftValue(C, this.usedFour(C) ? 0.5 : 1.6) : null;
    return `<div class="dv"><div class="grade-big">${v.round === 'UDFA' ? 'UDFA' : 'RD ' + v.round}<small>${v.pick ? 'PROJECTED PICK ~' + v.pick + ' · ' + v.range : v.range}${v.posRank ? ' · #' + v.posRank + ' ' + P.pos + ' IN CLASS' : ''}</small></div>
      <div class="dvg"><div><small>EST. ROOKIE DEAL</small><b>${this.money2(v.total)}</b><span>${v.round === 'UDFA' ? '3 years' : '4 years'}</span></div><div><small>SIGNING BONUS</small><b>${this.money2(v.bonus)}</b><span>est.</span></div><div><small>GUARANTEED</small><b>${Math.round(v.guar * 100)}%</b><span>of contract</span></div></div>
      ${stay ? `<p class="dim">If you return next season (and keep producing): <b>${stay.round === 'UDFA' ? 'UDFA' : 'Round ' + stay.round + ', pick ~' + stay.pick}</b> · ${this.money2(stay.total)} — with injury and production risk.</p>` : ''}
      <p class="hint">Estimates based on OVR, game grades, awards, scout buzz and program level. Rookie pay follows the published 2026 rookie scale (No. 1 pick ≈ $57.3M), scaled with the projected salary cap.</p></div>`;
  },
  review() {
    const C = this.C, s = C.season, me = this.team(C), dp = this.draftProj(C);
    if ((s.newAwards || []).length && !s.awShown) { s.awShown = true; return AWARDS.show(s.newAwards, C.player.first + ' ' + C.player.last + ' · ' + me.name, me.c1, () => this.review()); }
    const can = this.eligibleDraft(C), must = this.exhausted(C);
    UI.render(`<div class="page post"><div class="kicker">${C.calYear} SEASON REVIEW · ${me.name.toUpperCase()}</div><h2>${s.champion ? 'NATIONAL CHAMPIONS' : s.confChamp ? CONF_NAMES[me.conf].toUpperCase() + ' CHAMPIONS' : 'FINAL RECORD ' + s.w + '-' + s.l}</h2>
      <div class="grid2"><div class="card"><h4>YOUR SEASON · ${this.yearName(C)}</h4><p class="statline">${CAREER.statLine(C.player.pos, C.stats.season) || 'Did not record stats'}</p>
        <p>Games played ${s.gp} · Avg grade ${s.grades.length ? s.gradeAvg.toFixed(0) : '—'} · Final rank ${s.finalRank ? '#' + s.finalRank : 'NR'}${s.bowl ? ' · ' + s.bowl.name + (s.bowl.win ? ' W' : ' L') : ''}${s.redshirt && s.gp <= 4 ? '<br><b>Redshirt kept — you keep this year of eligibility.</b>' : ''}</p>
        <h4>AWARDS</h4><div class="news">${(s.newAwards || []).map((a) => `<div>🏆 ${U.esc(a)}</div>`).join('') || '<div class="dim">None this season.</div>'}</div></div>
      <div class="card"><h4>WHAT'S NEXT · DRAFT VALUE</h4>${can || must ? this.draftCard(C, true) : `<p>Projection: <b>${dp.label}</b> (not draft-eligible until after your 3rd season)</p>`}
        <div class="choices">${must ? '' : `<button class="btn" data-act="return">${this.usedFour(C) ? 'RETURN FOR A 5TH YEAR (' + (C.calYear + 1) + ') · 5-IN-5 WAIVER' : C.col.year === 3 ? 'RETURN FOR YOUR SENIOR SEASON (' + (C.calYear + 1) + ')' : 'RETURN FOR ' + (C.calYear + 1)}</button>`}
        ${must ? '' : `<button class="btn ghost" data-act="portal">ENTER THE TRANSFER PORTAL</button>`}
        ${can || must ? `<button class="btn gold" data-act="declare">DECLARE FOR THE ${C.calYear + 1} NFL DRAFT</button>` : ''}</div>
        ${must ? '<p class="dim">Your college eligibility is exhausted (5 seasons).</p>' : this.usedFour(C) ? '<p class="dim">You have played 4 seasons. A one-time waiver gives you a 5th year.</p>' : ''}</div></div></div>`);
    UI.app().onclick = (e) => this.click(e);
  },
  nextYear(transferTo) {
    const C = this.C, s = C.season;
    const keeps = s.redshirt && s.gp <= 4;
    C.col.seasons++; if (!keeps) C.col.year++; else C.col.rsYear = true;
    // offseason development
    const keys = POSITIONS[C.player.pos].key.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    for (const k of keys) C.player.ratings[k] = Math.min(99, C.player.ratings[k] + U.randi(1, 3));
    C.player.sp += 8; C.life.energy = 90; C.life.coachTrust = U.clamp(C.life.coachTrust - 4, 30, 100); C.life.brand = Math.round(C.life.brand * 0.85);
    C.col.injured = 0; C.col.inelig = 0; C.col.heismanHype = 0; C.calYear++; NIL.offseason(C);
    if (transferTo) { C.col.abbr = transferTo; C.col.transfers++; C.life.coachTrust = 45; C.col.chem = 40; C.col.captain = false; C.col.depth = 'Backup'; C.col.newTransfer = true; }
    else if (C.col.year <= 4 && U.chance(0.12 + this.team(C).p * 0.04)) { // a blue-chip recruit signs at your position
      C.col.pending5 = true; CAREER.release(`5-star ${C.player.pos} commits to ${this.team(C).name}`, `The nation's top-rated ${POSITIONS[C.player.pos].name.toLowerCase()} picked ${this.team(C).name}, setting up a camp battle with ${C.player.last}.`, null, 'team');
    }
    this.newSeason(C);
    C.story.queue.push(transferTo ? 'col_transfer' : 'col_newyear', 'col_camp');
    SAVE.autosave(C); this.tab = 'home'; this.hub('home');
  },
  portal() {
    const C = this.C, me = this.team(C), ovr = CAREER.ovr(C);
    const cands = COLLEGES.filter((t) => t.abbr !== me.abbr && Math.abs(t.p - me.p) <= 2).sort(() => Math.random() - 0.5).slice(0, 7).map((t) => {
      const inc = 61 + t.p * 3.3; const diff = ovr + 1 - inc, proj = diff >= 0 ? 'Projected starter' : diff >= -5 ? 'Competition for starter' : 'Depth'; return { t, proj, diff, o: NIL.portalOffer(C, t, proj) };
    }).sort((a, b) => b.t.p - a.t.p);
    this._portal = cands;
    UI.render(`<div class="page signing"><div class="kicker">TRANSFER PORTAL · ${C.calYear + 1}</div><h2>SCHOOLS INTERESTED IN YOU</h2><p class="lead">You can transfer and play immediately. Your coach trust and chemistry reset at a new school.</p>
      <div class="hats">${cands.map(({ t, proj, o }) => `<button class="hat" data-to="${t.abbr}" style="--c1:${t.c1};--c2:${t.c2}"><div class="cap"><span>${t.abbr}</span></div><b>${t.name}</b><small>${CONF_NAMES[t.conf]} · ${proj}</small><em class="nil-o">${NIL.fmt(o.total)}/yr</em><small class="dim">${NIL.fmt(o.rev)} rev share · ${NIL.fmt(o.nil)} NIL</small></button>`).join('')}</div>
      <p class="dim">Portal packages follow the 2026 market for your position and level of play; Group of Five budgets run well below the Power Four. Staying puts you back on your current school's revenue share.</p>
      <div class="row"><button class="btn ghost" id="stay">Withdraw — stay at ${me.name}</button></div></div>`);
    UI.app().onclick = (e) => { const b = e.target.closest('[data-to]'); if (b) { const pk = (this._portal || []).find((x) => x.t.abbr === b.dataset.to); if (pk) NIL.takeDeal(C, b.dataset.to, pk.o); CAREER.news('You transferred to ' + COLLEGE_BY[b.dataset.to].name + (pk && pk.o.total ? ' on a ' + NIL.fmt(pk.o.total) + ' NIL package' : '') + '.'); this.nextYear(b.dataset.to); } else if (e.target.id === 'stay') this.nextYear(); };
  },
  declare() {
    const C = this.C, v = this.draftValue(C);
    UI.modal(`<div class="story"><div class="kicker">DECLARE FOR THE ${C.calYear + 1} NFL DRAFT?</div><h2>${v.round === 'UDFA' ? 'PROJECTED UNDRAFTED' : 'PROJECTED ROUND ' + v.round}</h2>${this.draftCard(C, true)}
      <div class="choices"><button class="btn gold" data-m="yes">DECLARE</button><button class="btn ghost" data-m="close">Not yet</button></div></div>`, (m) => {
      if (m !== 'yes') return; UI.closeModal();
      CAREER.release(`${C.player.first} ${C.player.last} declares for the ${C.calYear + 1} NFL Draft`, `${COLLEGE.team(C).name}'s ${C.player.pos} is projected ${v.round === 'UDFA' ? 'as a priority free agent' : 'in round ' + v.round}.`, `"I'm ready," ${C.player.last} said.`);
      C.phase = 'stage3-pending'; C.draft = { year: C.calYear + 1, proj: v.label, pick: v.pick, round: v.round, range: v.range, total: v.total, bonus: v.bonus, posRank: v.posRank };
      SAVE.autosave(C); this.stage3();
    });
  },
  stage3() {
    const C = this.C, P = C.player;
    UI.render(`<div class="page post"><div class="kicker">ROAD TO GLORY · STAGE 2 COMPLETE</div><h2>DECLARED FOR THE ${C.draft.year} NFL DRAFT</h2>
      <div class="grid2"><div class="card"><h4>COLLEGE CAREER</h4><p><b>${U.esc(P.first)} ${U.esc(P.last)}</b> · ${P.pos} · OVR ${CAREER.ovr(C)}</p>${this.draftCard(C, false)}
        <div class="sched">${C.col.history.map((h) => `<div class="sg"><span>${h.year} · ${h.school}</span><b>${h.w}-${h.l}${h.note ? ' · ' + h.note : ''}</b><span>${CAREER.statLine(P.pos, h.st)}</span></div>`).join('')}</div>
        <h4>HONORS</h4><div class="news">${C.col.awards.map((a) => `<div>🏆 ${U.esc(a)}</div>`).join('') || '<div class="dim">—</div>'}</div></div>
      <div class="card"><h4>NEXT: STAGE 3 · THE NFL</h4><p class="dim">Scouting Combine, team interviews, draft night, then your pro career.</p><div class="row"><button class="btn big gold" data-act="stage3">BEGIN STAGE 3: NFL COMBINE</button></div><h4>SAVE YOUR CAREER</h4>
        <div class="row"><button class="btn" data-save="1">Slot 1</button><button class="btn" data-save="2">Slot 2</button><button class="btn" data-save="3">Slot 3</button><button class="btn" data-save="4">Slot 4</button><button class="btn" data-save="5">Slot 5</button></div>
        <div class="row"><button class="btn ghost" data-act="export">Export save file</button><button class="btn ghost" data-act="title">Title screen</button></div></div></div></div>`);
    UI.app().onclick = (e) => CAREER.hubClick(e);
  },
};
