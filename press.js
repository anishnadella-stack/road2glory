'use strict';
// =====================================================================
//  NFL MEDIA & TRADES
//  PRESS: post-game press conferences triggered by what actually happened (a losing streak, a benching, a coach firing,
//  a monster game, a trade request). Your answer moves Coach Trust, chemistry and Brand — and a coach who's been called
//  out in public can bench you for a week, while one you backed can give you the start over a slightly better player.
//  TRADE: request a trade (before the deadline after Week 9, or in the offseason). The front office grants or refuses it
//  based on your value, the team's record and your relationship with the staff; granted trades come with real suitors.
// =====================================================================
const TRADE = {
  DEADLINE_GI: 9,   // trades after Week 9 wait for the offseason (NFL deadline ~ Week 9)
  can(C) { const pr = C.pro; return C.level === 'nfl' && pr && pr.team && !(pr.tradeReq && ['pending', 'offers', 'offseason'].includes(pr.tradeReq.status)); },
  status(C) { return C.pro && C.pro.tradeReq; },
  request(C, quiet) {
    const pr = C.pro, s = C.season, T = NFL.team(C);
    const inSeason = C.phase === 'nfl-season' && s && !s.over;
    pr.tradeReq = { status: inSeason && s.gi > this.DEADLINE_GI ? 'offseason' : 'pending', wk: s ? s.gi : 0, year: pr.year };
    C.life.coachTrust = U.clamp(C.life.coachTrust - 10, 0, 100); pr.chem = U.clamp((pr.chem || 50) - 8, 0, 100);
    if (!quiet) CAREER.release(`${C.player.first} ${C.player.last} requests a trade from the ${T.name}`, `Sources say the ${C.player.pos} has asked to be moved${pr.tradeReq.status === 'offseason' ? '. With the deadline passed, the team says it will revisit the request this offseason' : ''}.`, `"I want to be somewhere I can win and be myself," ${C.player.last} said.`, 'team');
    PRESS.queue(C, 'tradereq');
  },
  // odds the front office moves you this week
  grantP(C) {
    const pr = C.pro, s = C.season, ovr = CAREER.ovr(C), losing = s && s.l > s.w;
    let p = 0.28 + (losing ? 0.18 : 0) + (ovr < 80 ? 0.12 : ovr >= 88 ? -0.15 : 0) + (C.life.coachTrust < 35 ? 0.12 : 0) + (pr.depth !== 'Starter' ? 0.1 : 0);
    if (pr.contract && pr.contract.rookie && pr.round === 1) p -= 0.1;   // teams rarely give up on a first-rounder
    return U.clamp(p, 0.08, 0.8);
  },
  suitors(C, n) {
    const me = C.pro.team, L = C.nfl.teams;
    return NFL_TEAMS.filter((t) => t.abbr !== me).map((t) => ({ t, k: (L[t.abbr] ? L[t.abbr].r : 80) + U.rand(-6, 6) })).sort((a, b) => b.k - a.k).slice(0, 12).sort(() => Math.random() - 0.5).slice(0, n || 3).map((x) => x.t.abbr);
  },
  // weekly: resolve a pending request (called after each game / bye)
  week(C) {
    const R = C.pro && C.pro.tradeReq; if (!R || R.status !== 'pending') return;
    const s = C.season;
    if (s && s.gi > this.DEADLINE_GI) { R.status = 'offseason'; CAREER.news(`<b>TRADE REQUEST:</b> The deadline passed. The ${NFL.team(C).name} will revisit it this offseason.`); return; }
    if (U.chance(this.grantP(C))) { R.status = 'offers'; R.offers = this.suitors(C, 3); CAREER.news(`<b>TRADE REQUEST:</b> The front office is taking calls. ${R.offers.length} teams have made offers — check your Home tab.`); }
    else if (U.chance(0.22)) { R.status = 'denied'; C.life.coachTrust = U.clamp(C.life.coachTrust - 4, 0, 100); CAREER.news(`<b>TRADE REQUEST DENIED:</b> The ${NFL.team(C).name} say you're not going anywhere.`); PRESS.queue(C, 'denied'); }
  },
  // offseason: the team settles it before the new year
  offseason(C) { const R = C.pro && C.pro.tradeReq; if (R && (R.status === 'offseason' || R.status === 'pending')) { if (U.chance(Math.min(0.85, this.grantP(C) + 0.35))) { R.status = 'offers'; R.offers = this.suitors(C, 3); CAREER.news('<b>TRADE REQUEST:</b> Offseason offers are in — check your Home tab.'); } else { R.status = 'denied'; CAREER.news('<b>TRADE REQUEST DENIED:</b> The team keeps you.'); } } },
  exec(C, abbr) {
    const pr = C.pro, old = NFL.team(C), nu = NFL_BY[abbr]; if (!nu) return;
    pr.team = abbr; if (pr.contract) pr.contract.team = abbr; pr.incRoll = null; pr.tradeReq = { status: 'done', to: abbr, year: pr.year };
    C.life.coachTrust = 52; pr.chem = 45; pr.benchedWk = 0;
    const s = C.season;
    if (C.phase === 'nfl-season' && s && !s.over && C.nfl.weeks) {   // the rest of the schedule is now the new team's
      for (let i = s.gi; i < s.schedule.length && i < C.nfl.weeks.length; i++) {
        const g = C.nfl.weeks[i].find((x) => x.h === abbr || x.a === abbr);
        if (!g) { s.schedule[i] = { week: i + 1, o: null, label: 'Week ' + (i + 1), t: 'bye', res: null }; continue; }
        const o = g.h === abbr ? g.a : g.h, sameDiv = NFL_BY[o].conf === nu.conf && NFL_BY[o].div === nu.div;
        s.schedule[i] = { week: i + 1, o, home: g.h === abbr && g.prime !== 'International Series', neutral: g.prime === 'International Series', label: 'Week ' + (i + 1), t: 'reg', prime: g.prime, div: sameDiv, conf: NFL_BY[o].conf === nu.conf, res: null };
      }
      const T = C.nfl.teams[abbr]; if (T) { s.w = T.w; s.l = T.l; }
    }
    const pick = U.pick(['a 2nd-round pick', 'a 3rd-round pick', 'a 4th-round pick and a player', 'a conditional 5th-round pick', 'a 2027 3rd-round pick']);
    CAREER.release(`TRADE: ${C.player.first} ${C.player.last} dealt to the ${nu.name}`, `The ${old.name} receive ${pick} for the ${C.player.pos}.`, `"Grateful for my time in ${old.name.split(' ').slice(0, -1).join(' ') || old.name}. Ready to go to work," ${C.player.last} said.`, 'team');
    NFL.depthEval(C, true); SAVE.autosave(C);
  },
  card(C) {
    const R = C.pro && C.pro.tradeReq, T = NFL.team(C);
    if (R && R.status === 'offers') return `<div class="card trade"><h4>TRADE OFFERS</h4><p>The ${T.name} are ready to move you. Pick your destination — or pull the request.</p>
      <div class="hats">${R.offers.map((a) => { const t = NFL_BY[a], r = C.nfl.teams[a]; return `<button class="hat" data-trade="${a}" style="--c1:${t.c1};--c2:${t.c2}"><div class="cap"><span>${a}</span></div><b>${t.name}</b><small>${r ? r.w + '-' + r.l : ''}</small></button>`; }).join('')}</div>
      <div class="row"><button class="btn ghost" data-trade="stay">Pull the request — stay</button></div></div>`;
    const st = R && R.status, inSeason = C.phase === 'nfl-season' && C.season && !C.season.over, late = inSeason && C.season.gi > this.DEADLINE_GI;
    const line = st === 'pending' ? 'You asked to be traded. The front office is weighing calls week to week.' : st === 'offseason' ? 'Your request is on hold until the offseason (the deadline passed).' : st === 'denied' ? 'The team turned down your last request. You can ask again — it will cost more trust.' : late ? 'The trade deadline has passed; a request now is handled in the offseason.' : 'Not happy where you are? You can ask to be moved. Expect Coach Trust and chemistry to take a hit.';
    return `<div class="card trade"><h4>TRADE STATUS</h4><p class="dim">${line}</p>${this.can(C) ? '<button class="btn ghost" data-trade="req">REQUEST A TRADE</button>' : ''}</div>`;
  },
  click(C, v) {
    if (v === 'req') { UI.modal(`<div class="story"><div class="kicker">REQUEST A TRADE</div><h2>ASK THE ${U.esc(NFL.team(C).name.toUpperCase())} TO MOVE YOU?</h2><p>It goes public. Coach Trust −10, team chemistry −8. The front office decides week to week (better odds if the team is losing, if you're not a cornerstone, or if the staff has soured on you). After the Week ${this.DEADLINE_GI} deadline it waits for the offseason.</p><div class="choices"><button class="btn gold" data-m="yes">Request it</button><button class="btn ghost" data-m="no">Never mind</button></div></div>`, (m) => { UI.closeModal(); if (m === 'yes') { this.request(C); SAVE.autosave(C); } NFL.hub('home'); }); return; }
    if (v === 'stay') { C.pro.tradeReq = { status: 'withdrawn', year: C.pro.year }; C.life.coachTrust = U.clamp(C.life.coachTrust + 3, 0, 100); CAREER.news('<b>TRADE REQUEST:</b> You pulled the request. Some fences to mend. Trust +3'); SAVE.autosave(C); return NFL.hub('home'); }
    this.exec(C, v); NFL.hub('home');
  },
};

const PRESS = {
  queue(C, kind, X) { C.pro.press = C.pro.press || []; if (!C.pro.press.some((p) => p.kind === kind)) C.pro.press.push(Object.assign({ kind }, X || {})); },
  // what happened this week → which presser (called from postGame)
  afterGame(C, M, grade, win, oldDepth) {
    const pr = C.pro, s = C.season; if (!pr) return;
    const streak = (() => { let n = 0; for (let i = C.stats.games.length - 1; i >= 0 && !C.stats.games[i].w; i--) n++; return n; })();
    if (oldDepth === 'Starter' && pr.depth !== 'Starter') this.queue(C, 'benched');
    else if (streak >= 3 && U.chance(0.7)) this.queue(C, 'losing', { n: streak });
    else if (grade != null && grade >= 88 && U.chance(0.6)) this.queue(C, 'big');
    else if (s.coachFired && !s.coachPress) { s.coachPress = true; this.queue(C, 'coach'); }
    if (pr.benchedWk > 0) pr.benchedWk--;
  },
  Q: {
    losing: (C, X) => ({ h: `${X.n} STRAIGHT LOSSES`, q: `"That's ${X.n} in a row. What's going on in that locker room?"`, a: [
      { t: 'Put it on yourself: "I have to be better. Period."', fx: { trust: 4, brand: 1, chem: 3 } },
      { t: 'Back the coaches: "We believe in this staff and this plan."', fx: { trust: 6, chem: 1 } },
      { t: 'Question the game plan: "We\'re not putting guys in position to make plays."', fx: { trust: -14, brand: 3, chem: -4, bench: 0.45 } },
      { t: 'Blame teammates: "Some guys need to look in the mirror."', fx: { trust: -6, chem: -12, brand: -2 } }] }),
    benched: () => ({ h: 'BENCHED', q: '"You lost the starting job this week. How do you take that?"', a: [
      { t: 'Support it: "Coach makes the call. I\'ll earn it back on the practice field."', fx: { trust: 8, chem: 3, back: 0.35 } },
      { t: 'Stay vague: "We\'ll see. I just want to help the team."', fx: { trust: 1 } },
      { t: 'Push back: "I should be out there. Everyone saw the tape."', fx: { trust: -10, brand: 2 } },
      { t: '"Maybe it\'s time for a fresh start somewhere else."', fx: { trust: -12, brand: 2, trade: true } }] }),
    big: () => ({ h: 'BIG DAY', q: '"Huge game today. Was that your best performance as a pro?"', a: [
      { t: 'Credit the guys up front: "None of that happens without them."', fx: { trust: 3, chem: 6, brand: 2 } },
      { t: 'Stay hungry: "Felt good. Back to work tomorrow."', fx: { trust: 4, brand: 1 } },
      { t: 'Embrace it: "I\'m the best at my position in this league. Write it down."', fx: { brand: 7, trust: -4, chem: -3 } }] }),
    coach: (C) => ({ h: 'NEW HEAD COACH', q: `"The ${NFL.team(C).name} fired the head coach. Your reaction?"`, a: [
      { t: 'Back the interim: "We\'re all in for whoever leads us."', fx: { trust: 8, chem: 2 } },
      { t: 'Honor the old staff: "He made me the player I am. That one stings."', fx: { trust: -2, chem: 3, brand: 2 } },
      { t: '"It was time. We needed a change."', fx: { trust: 3, chem: -6, brand: 1 } }] }),
    tradereq: () => ({ h: 'TRADE REQUEST', q: '"Is it true you\'ve asked out? Why?"', a: [
      { t: 'Keep it in house: "That\'s between me and the front office."', fx: { trust: 3 } },
      { t: 'Be honest: "I want a role that fits me. No hard feelings."', fx: { brand: 2 } },
      { t: 'Go scorched-earth: "This organization doesn\'t know how to win."', fx: { trust: -10, chem: -8, brand: 4, bench: 0.5 } }] }),
    denied: () => ({ h: 'REQUEST DENIED', q: '"They said no. Are you going to play hard for this team?"', a: [
      { t: '"I\'m a pro. I\'ll give everything I have every Sunday."', fx: { trust: 9, chem: 4 } },
      { t: '"We\'ll see how it plays out."', fx: { trust: -3 } },
      { t: 'Threaten a holdout: "Not under these circumstances."', fx: { trust: -14, chem: -6, brand: 2, bench: 0.6 } }] }),
  },
  pending(C) { return !!(C.pro && C.pro.press && C.pro.press.length); },
  // show the next presser; done() continues the flow
  show(C, done) {
    const P = C.pro.press.shift(); if (!P) return done && done(); const Q = this.Q[P.kind](C, P); const T = NFL.team(C);
    UI.modal(`<div class="story press"><div class="kicker">POST-GAME PRESS CONFERENCE · ${U.esc(T.name.toUpperCase())}</div><h2>${U.esc(Q.h)}</h2><p class="pq">${U.esc(Q.q)}</p>
      <div class="choices col">${Q.a.map((a, i) => `<button class="btn ${i === 0 ? 'gold' : 'ghost'}" data-m="${i}">${U.esc(a.t)}</button>`).join('')}</div><p class="dim">What you say gets back to the coaches.</p></div>`, (m) => {
      UI.closeModal(); const A = Q.a[+m] || Q.a[0], f = A.fx, L = C.life, pr = C.pro, out = [];
      if (f.trust) { L.coachTrust = U.clamp(L.coachTrust + f.trust, 0, 100); out.push('Coach Trust ' + (f.trust > 0 ? '+' : '') + f.trust); }
      if (f.chem) { pr.chem = U.clamp((pr.chem || 50) + f.chem, 0, 100); out.push('Chemistry ' + (f.chem > 0 ? '+' : '') + f.chem); }
      if (f.brand) { L.brand += f.brand; out.push('Brand ' + (f.brand > 0 ? '+' : '') + f.brand); }
      // the coach answers back in his depth chart: a public shot can sit you for a week, loyalty can earn you the nod
      if (f.bench && U.chance(f.bench + (L.coachTrust < 30 ? 0.2 : 0))) { pr.benchedWk = 1; out.push('the coach benches you next week'); CAREER.release(`${C.player.last} benched after comments`, `The ${T.name} will start a backup at ${C.player.pos} this week. "We play the guys who are all in," the head coach said.`, null, 'team'); }
      if (f.back && U.chance(f.back) && pr.gap > -4) { pr.coachNod = 1; out.push('the coach gives you the start back next week'); }
      if (f.trade && TRADE.can(C)) TRADE.request(C, true);
      CAREER.news(`<b>PRESS:</b> "${U.esc(A.t.replace(/^[^"]*"|"$/g, '') || A.t)}" — ${out.join(', ') || 'no fallout'}.`);
      CAREER.clampLife && CAREER.clampLife(); NFL.depthEval(C, true); SAVE.autosave(C);
      if (this.pending(C)) return this.show(C, done); done && done();
    });
  },
};
