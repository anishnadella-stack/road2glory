'use strict';
// =====================================================================
//  NIL & MONEY (college) — sponsorship offers you pick, a school revenue-share deal once you
//  earn a role, weekly living expenses, taxes set aside, and a college shop to spend it in.
//  Tuned so money is tight as a freshman backup and opens up as your role and brand grow.
//  Dollar amounts are game estimates, not real market data.
// =====================================================================
const NIL_TAX = 0.25; // share set aside for taxes on NIL income (estimate)
const NIL_BRANDS = {
  local: ['Pizza place near campus', 'Local car wash', 'Barbershop downtown', 'Family-owned BBQ joint', 'Campus coffee shop', 'Local gym', 'Phone repair shop', 'Mattress store'],
  regional: ['Regional bank', 'Car dealership group', 'Grocery chain', 'Credit union', 'Law firm billboard', 'Regional restaurant chain', 'Home builder'],
  national: ['Sports drink brand', 'Athletic apparel brand', 'Video game publisher', 'Fast-food chain', 'Telecom company', 'Headphone brand', 'Trading card company'],
};
const COL_SHOP = [
  { id: 'cfilm', kind: 'boost', name: 'Film & analytics app (month)', cost: 250, games: 3, fx: { AWR: 3 }, d: '+3 Awareness for 3 games' },
  { id: 'crec', kind: 'boost', name: 'Massage + cold tub sessions', cost: 350, games: 3, fx: { STA: 2 }, energy: 12, d: '+12 energy now, +2 STA for 3 games' },
  { id: 'cpos', kind: 'boost', name: 'Private position coach', cost: 1200, games: 2, fx: 'pos3', d: '+3 to your top position skills for 2 games' },
  { id: 'cspeed', kind: 'boost', name: 'Speed & agility weekend', cost: 2000, games: 2, fx: { SPD: 1, ACC: 2, AGI: 1 }, d: '+1 SPD, +2 ACC, +1 AGI for 2 games' },
  { id: 'cmind', kind: 'perm', name: 'Sports psychologist', cost: 2500, d: 'Stadium Pulse rattles you 40% less', once: true },
  { id: 'cgym', kind: 'perm', name: 'Home gym equipment', cost: 3500, d: '+1 skill point every week', once: true },
  { id: 'cnutri', kind: 'perm', name: 'Personal nutritionist', cost: 5000, d: '+2 STA now, +3 energy every week', once: true },
  { id: 'ctrainer', kind: 'perm', name: 'Summer private trainer', cost: 10000, d: '+1 to two position skills every offseason', once: true },
  { id: 'cfam', kind: 'life', name: 'Fly your family in for a game', cost: 650, energy: 10, brand: 1, d: '+10 energy, +1 brand (repeatable)' },
  { id: 'cdrip', kind: 'life', name: 'Gameday wardrobe', cost: 900, brand: 3, d: '+3 Brand', once: true },
  { id: 'ccar', kind: 'life', name: 'Used car', cost: 7500, brand: 2, d: '+2 Brand; +$30/week in gas & insurance; +2 energy/week', once: true },
  { id: 'cinvest', kind: 'life', name: 'Invest $5,000 in an index fund', cost: 5000, d: 'Grows ~7%/yr; carries into your pro bank account (repeatable)' },
];
const NIL = {
  fmt(v) { v = Math.round(v || 0); return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString(); },
  ensure(C) {
    const c = C.col; if (!c) return;
    if (c.cash == null) c.cash = C.signed && C.signed.walkOn ? 250 : 500;
    if (c.walkOn && !c.loan) { c.loan = 4500; c.cash += 4500; CAREER.news('<b>MONEY:</b> No scholarship means you pay tuition. Family help and a $4,500 student loan cover the first stretch. You\'ll need a job (NIL tab) or deals to keep up.'); }
    c.deals = c.deals || []; c.offers = c.offers || []; c.invest = c.invest || 0; c.revShare = c.revShare || 0;
    C.boosts = C.boosts || []; C.perks = C.perks || {}; C.owned = C.owned || {};
  },
  // ---------- NIL OFFERS (recruiting + transfer portal) ----------
  // Calibrated to 2025-26 reporting: On3 high-school NIL valuations (top-5 HS QBs ~$1M, QBs 6-10 ~$540K, top WRs ~$360K,
  // top EDGEs ~$240K) and the 2026 transfer-portal price ranges by position (CBS Sports: QB avg $1.5-2.5M / high $3.5M+,
  // WR avg $500-800K, EDGE avg $600K-1M, CB avg $400-700K, LB avg $250-500K, RB avg $400-700K, specialists $50-200K).
  // Packages blend school revenue share (House settlement cap $20.5M across a whole athletic department) with
  // collective / third-party NIL. Group of Five and FCS budgets are a fraction of the Power Four's.
  MKT_POS: { QB: 3.3, WR: 1.2, DE: 1.0, HB: 0.85, CB: 0.95, LB: 0.75, OL: 0.9, K: 0.25 },
  MKT_PORTAL: { QB: [875e3, 2e6, 3.6e6], HB: [250e3, 550e3, 1.1e6], WR: [400e3, 650e3, 1.6e6], DE: [400e3, 800e3, 1.4e6], LB: [200e3, 375e3, 750e3], CB: [250e3, 550e3, 950e3], OL: [400e3, 750e3, 1.1e6], K: [60e3, 100e3, 180e3] },
  tierF(p) { return p >= 6 ? 1.25 : p >= 5 ? 1 : p >= 4 ? 0.75 : p >= 3 ? 0.4 : p >= 2 ? 0.22 : 0.1; },
  rnd(seed) { let h = 2166136261; for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; },   // stable per player+school (offers don't flicker)
  hsOffer(C, s, interest) {
    const stars = CAREER.starsFor(CAREER.recruitScore(C)), base = { 5: 300e3, 4: 120e3, 3: 28e3, 2: 6e3 }[stars] || 2e3;
    const pos = this.MKT_POS[C.player.pos] || 0.8, j = 0.85 + this.rnd(C.player.first + C.player.last + s.abbr) * 0.3;
    const v = base * pos * this.tierF(s.p) * (0.85 + (interest || 50) / 330) * j;
    const total = Math.max(1500, Math.round(v / 5000) * 5000 || Math.round(v / 500) * 500), rev = s.p >= 4 ? 0.6 : 0.35;
    return { total, rev: Math.round(total * rev / 500) * 500, nil: total - Math.round(total * rev / 500) * 500, stars };
  },
  portalOffer(C, t, proj) {
    const ovr = CAREER.ovr(C), R = this.MKT_PORTAL[C.player.pos] || [200e3, 400e3, 800e3];
    const v0 = ovr >= 86 ? U.lerp(R[1], R[2], U.clamp((ovr - 86) / 8, 0, 1)) : ovr >= 76 ? U.lerp(R[0], R[1], (ovr - 76) / 10) : R[0] * U.clamp((ovr - 60) / 16, 0.15, 1);
    const role = proj === 'Projected starter' ? 1 : proj === 'Competition for starter' ? 0.7 : 0.4, j = 0.88 + this.rnd(C.player.last + t.abbr + C.calYear) * 0.24;
    const total = Math.round(v0 * this.tierF(t.p) * role * j / 5000) * 5000, rev = t.p >= 4 ? 0.55 : 0.35;
    return { total, rev: Math.round(total * rev / 5000) * 5000, nil: total - Math.round(total * rev / 5000) * 5000 };
  },
  offerTag(o, short) { return o && o.total ? (short ? this.fmt(o.total) + '/yr' : this.fmt(o.total) + '/yr NIL (' + this.fmt(o.rev) + ' rev share + ' + this.fmt(o.nil) + ' collective)') : 'No NIL offer'; },
  // the package you signed is paid in your first season there (weekly), on top of anything your role earns
  takeDeal(C, abbr, o) { if (!o || !o.total) return; C.nilDeal = { abbr, total: o.total, rev: o.rev, nil: o.nil, seasons: 1 }; },
  // school revenue-share (direct pay from the athletic department) — set each season from your role
  season(C) {
    this.ensure(C); const c = C.col, t = COLLEGE_BY[c.abbr], ovr = CAREER.ovr(C);
    const base = [0, 0, 4000, 12000, 30000, 70000, 140000][Math.min(6, t.p)] || 0;
    const posF = { QB: 1.8, HB: 1.1, WR: 1.15, DE: 1.2, CB: 1, LB: 0.9, K: 0.3 }[C.player.pos] || 1;
    const q = U.clamp((ovr - 66) / 14, 0.2, 1.7);
    const role = c.depth === 'Starter' ? 1 : c.year >= 2 && c.depth === 'Backup' ? 0.18 : 0;
    c.revShare = Math.round(base * posF * q * role / 500) * 500;
    const dl = C.nilDeal; if (dl && dl.abbr === c.abbr && dl.seasons > 0) { dl.seasons--; if (dl.total > c.revShare) { c.revShare = dl.total; CAREER.news(`<b>NIL:</b> Your signed package with ${t.name} kicks in — ${this.fmt(dl.total)} this season (paid weekly).`); return; } }
    if (c.revShare) CAREER.news(`<b>NIL:</b> ${t.name} offers you a revenue-share agreement worth ${this.fmt(c.revShare)} this season (paid weekly).`);
  },
  // weekly costs: food/phone/gas/books for everyone; a walk-on with no scholarship also pays tuition + housing
  expenses(C) { const c = C.col; return 165 + (c.walkOn ? 640 : 0) + (C.owned.ccar ? 45 : 0) + (c.year >= 3 ? 25 : 0); },
  JOBS: [
    { id: 'none', name: 'No job', pay: 0, e: 0, sp: 0, d: 'All your time goes to football and class' },
    { id: 'campus', name: 'Campus rec center', pay: 260, e: 5, sp: 0, d: '~16 hrs/week · $260' },
    { id: 'delivery', name: 'Food delivery driver', pay: 380, e: 8, sp: 1, d: '~22 hrs/week · $380 · costs a little film time' },
    { id: 'nights', name: 'Overnight warehouse shifts', pay: 560, e: 13, sp: 2, d: '~30 hrs/week · $560 · brutal on sleep and prep' },
  ],
  // weekly cash flow; returns news lines
  week(C, grade) {
    this.ensure(C); const c = C.col, L = C.life, lines = [];
    let inc = 0;
    // social posts pay a little once your brand is real
    if (L.brand >= 40) inc += (L.brand - 35) * 12 * (0.5 + COLLEGE_BY[c.abbr].p * 0.1);
    if (c.revShare) inc += c.revShare / 12;
    if (!c.walkOn) c.cash += 120; // cost-of-attendance stipend (scholarship players only, untaxed)
    for (const d of c.deals) {
      let pay = d.pay; if (d.perf && grade != null && grade >= 80) { pay += d.perf; lines.push(`${d.brand}: performance bonus ${this.fmt(d.perf)}`); }
      inc += pay; L.energy -= d.e; L.brand += d.b; d.left--;
    }
    const done = c.deals.filter((d) => d.left <= 0); c.deals = c.deals.filter((d) => d.left > 0);
    for (const d of done) lines.push(`NIL deal with ${d.brand} completed.`);
    const job = this.JOBS.find((j) => j.id === (c.job || 'none')) || this.JOBS[0];
    if (job.pay) { inc += 0; c.cash += job.pay; L.energy -= job.e; C.player.sp = Math.max(0, C.player.sp - job.sp); lines.push(`<b>Job:</b> ${job.name} +${this.fmt(job.pay)} (−${job.e} energy)`); }
    const ag = typeof STAFF !== 'undefined' ? STAFF.fx(C, 'nil') : 0; if (ag && inc > 0) { const gain = inc * ag, fee = (inc + gain) * 0.1; inc = inc + gain - fee; lines.push(`<b>NIL agent:</b> +${this.fmt(gain)} negotiated, ${this.fmt(fee)} fee`); }
    const paid0 = c.staffPaid || 0; if (typeof STAFF !== 'undefined') STAFF.week(C); const ret = (c.staffPaid || 0) - paid0;
    const tax = inc * NIL_TAX, exp = this.expenses(C);
    c.cash += inc - tax - exp; c.nil = (c.nil || 0) + inc;
    if (C.owned.ccar) L.energy += 2; if (C.perks.cnutri) L.energy += 3; if (C.perks.cgym) C.player.sp += 1;
    lines.unshift(`<b>Money:</b> NIL & rev-share ${this.fmt(inc)} − taxes set aside ${this.fmt(tax)} − living costs ${this.fmt(exp)}${ret ? ' − your team ' + this.fmt(ret) : ''} → balance ${this.fmt(c.cash)}`);
    if (c.cash < 0) { L.energy -= 4; L.coachTrust -= 0.5; lines.push('You are in the red: money stress is costing you sleep (−4 energy). Pick up an NIL deal or spend less.'); }
    // new offers
    if (c.offers.length < 3 && U.chance(0.25 + Math.min(0.45, L.brand / 160) + (c.depth === 'Starter' ? 0.15 : 0))) { const o = this.genOffer(C); c.offers.push(o); lines.push(`<b>NIL offer:</b> ${o.brand} — open the NIL & Money tab.`); }
    c.offers.forEach((o) => o.exp--); c.offers = c.offers.filter((o) => o.exp > 0);
    return lines;
  },
  genOffer(C) {
    const c = C.col, b = C.life.brand, t = COLLEGE_BY[c.abbr];
    const tier = b >= 75 ? 'national' : b >= 55 ? (U.chance(0.4) ? 'national' : 'regional') : b >= 30 ? (U.chance(0.35) ? 'regional' : 'local') : 'local';
    const base = { local: U.rand(40, 220), regional: U.rand(350, 1300), national: U.rand(2000, 7500) }[tier];
    const role = c.depth === 'Starter' ? 1.5 : c.depth === 'Backup' ? 1 : 0.65, pos = { QB: 1.4, HB: 1.15, WR: 1.15 }[C.player.pos] || 1, prog = 1 + (t.p - 3) * 0.08;
    const pay = Math.round(base * role * pos * prog / 10) * 10;
    const lump = U.chance(0.3), weeks = lump ? 1 : U.randi(3, 8);
    const brand = U.pick(NIL_BRANDS[tier]);
    return { id: Math.random().toString(36).slice(2, 8), brand, tier, pay: lump ? pay * 3 : pay, weeks, lump, e: lump ? 6 : U.randi(1, tier === 'national' ? 4 : 3), b: tier === 'national' ? 0.9 : tier === 'regional' ? 0.5 : 0.25,
      perf: !lump && U.chance(0.3) ? Math.round(pay * 0.6 / 10) * 10 : 0, risky: tier !== 'local' && U.chance(0.12), exp: 3,
      what: lump ? U.pick(['Autograph signing', 'Youth camp appearance', 'Store opening', 'Photo shoot']) : U.pick(['Two social posts a week', 'Weekly video ad', 'In-store appearances', 'Radio spot + posts']) };
  },
  accept(C, id) {
    const c = C.col, o = c.offers.find((x) => x.id === id); if (!o) return;
    if (c.deals.length >= 3 && !o.lump) return UI.toast('Max 3 active deals — finish one first');
    c.offers = c.offers.filter((x) => x !== o);
    if (o.risky && U.chance(0.35)) { C.life.coachTrust -= 8; CAREER.news(`<b>Compliance:</b> the ${o.brand} deal wasn't properly disclosed. Coach Trust −8.`); }
    if (o.lump) { const tax = o.pay * NIL_TAX; c.cash += o.pay - tax; c.nil = (c.nil || 0) + o.pay; C.life.energy -= o.e; C.life.brand += 1.5; CAREER.news(`<b>NIL:</b> ${o.what} for ${o.brand}: ${this.fmt(o.pay)}`); }
    else { c.deals.push({ brand: o.brand, pay: o.pay, left: o.weeks, e: o.e, b: o.b, perf: o.perf }); CAREER.news(`<b>NIL:</b> signed with ${o.brand}: ${this.fmt(o.pay)}/week for ${o.weeks} weeks.`); }
    CAREER.clampLife(); SAVE.autosave(C);
  },
  buy(C, id) {
    const it = COL_SHOP.find((x) => x.id === id), c = C.col, pr = it && Math.round(CAREER.priceOf(C, it)); if (!it || c.cash < pr || (it.once && C.owned[it.id])) return;
    c.cash -= pr; CAREER.bought(C, it); if (it.once) C.owned[it.id] = true;
    if (it.kind === 'boost') C.boosts.push({ id: it.id, name: it.name, fx: it.fx, games: it.games, inj: it.inj || 1 });
    if (it.kind === 'perm') { C.perks[it.id] = true; if (it.id === 'cnutri') C.player.ratings.STA = Math.min(99, C.player.ratings.STA + 2); }
    if (it.id === 'cinvest') c.invest += it.cost;
    if (it.brand) C.life.brand += it.brand; if (it.energy) C.life.energy += it.energy;
    CAREER.clampLife(); CAREER.news('<b>Bought:</b> ' + it.name + ' (' + this.fmt(pr) + ')'); UI.toast('Purchased: ' + it.name); SAVE.autosave(C);
  },
  tickBoosts(C) { C.boosts = (C.boosts || []).map((b) => Object.assign(b, { games: b.games - 1 })).filter((b) => b.games > 0); },
  offseason(C) {
    const c = C.col; this.ensure(C); c.invest = Math.round(c.invest * 1.07);
    c.deals = []; c.offers = [];
    if (C.perks.ctrainer) for (const k of POSITIONS[C.player.pos].key.slice(0, 2)) C.player.ratings[k] = Math.min(99, C.player.ratings[k] + 1);
  },
  tab(C) {
    this.ensure(C); const c = C.col, own = C.owned;
    const row = (it) => { const pr = Math.round(CAREER.priceOf(C, it)), owned = it.once && own[it.id], can = c.cash >= pr && !owned; return `<div class="shop-i ${it.kind}"><div><b>${it.name}</b><small>${it.d}</small></div><span>${this.fmt(pr)}</span>${owned ? '<em class="offer">OWNED</em>' : `<button class="btn sm ${can ? 'gold' : 'ghost'}" data-cbuy="${it.id}" ${can ? '' : 'disabled'}>Buy</button>`}</div>`; };
    const nilWk = (C.life.brand >= 40 ? (C.life.brand - 35) * 12 * (0.5 + COLLEGE_BY[c.abbr].p * 0.1) : 0) + c.deals.reduce((a, d) => a + d.pay, 0), tw = typeof STAFF !== 'undefined' ? STAFF.weekly(C, { nil: nilWk }) : { items: [], total: 0 };
    const wkInc = (C.life.brand >= 40 ? (C.life.brand - 35) * 12 * (0.5 + COLLEGE_BY[c.abbr].p * 0.1) : 0) + c.revShare / 12 + c.deals.reduce((a, d) => a + d.pay, 0);
    return `<div class="grid2"><div class="card"><h4>BANK ACCOUNT</h4><div class="dvg"><div><small>BALANCE</small><b class="${c.cash < 0 ? 'dn' : ''}">${this.fmt(c.cash)}</b></div><div><small>WEEKLY IN</small><b>${this.fmt(wkInc)}</b><span>before taxes</span></div><div><small>WEEKLY OUT</small><b>${this.fmt(this.expenses(C) + tw.total)}</b><span>living ${this.fmt(this.expenses(C))}${tw.total ? ' + your team ' + this.fmt(tw.total) : ''}</span></div></div>
        ${tw.items.length ? `<p class="dim">Your Team each week: ${tw.items.map((x) => U.esc(x.name) + ' ' + this.fmt(x.amt)).join(' · ')}</p>` : ''}
        <p>NIL earned so far: <b>${this.fmt(c.nil)}</b> · Invested: <b>${this.fmt(c.invest)}</b> · School revenue share: <b>${c.revShare ? this.fmt(c.revShare) + '/season' : 'none yet'}</b></p>
        <p class="hint">${c.revShare ? '' : 'Schools pay revenue share to players who earn a role. Win the starting job (or be a contributor as an upperclassman) to get one. '}About ${Math.round(NIL_TAX * 100)}% of NIL income is set aside for taxes. Your brand drives the size of offers.</p>
        <h4>ACTIVE DEALS (${c.deals.length}/3)</h4>${c.deals.map((d) => `<div class="shop-i boost"><div><b>${U.esc(d.brand)}</b><small>${d.left} week${d.left === 1 ? '' : 's'} left · −${d.e} energy/week${d.perf ? ' · bonus ' + this.fmt(d.perf) + ' for a B+ game' : ''}</small></div><span>${this.fmt(d.pay)}/wk</span><span></span></div>`).join('') || '<p class="dim">No active deals.</p>'}
        <h4>OFFERS</h4>${c.offers.map((o) => `<div class="shop-i ${o.tier === 'national' ? 'perm' : o.tier === 'regional' ? 'life' : 'boost'}"><div><b>${U.esc(o.brand)}</b><small>${o.what} · ${o.lump ? 'one-time' : o.weeks + ' weeks'} · −${o.e} energy${o.lump ? '' : '/week'}${o.perf ? ' · performance bonus' : ''}${o.risky ? ' · <b>unclear paperwork</b>' : ''} · expires in ${o.exp} wk</small></div><span>${this.fmt(o.pay)}${o.lump ? '' : '/wk'}</span><button class="btn sm gold" data-nilacc="${o.id}">Sign</button></div>`).join('') || '<p class="dim">No offers right now. Brand, starting and big games bring them in.</p>'}</div>
      <div class="card"><h4>JOB ${c.walkOn ? '· NO SCHOLARSHIP — TUITION IS ON YOU' : ''}</h4>${this.JOBS.map((j) => `<div class="shop-i ${(c.job || 'none') === j.id ? 'perm' : 'boost'}"><div><b>${j.name}</b><small>${j.d}${j.e ? ' · −' + j.e + ' energy/wk' : ''}</small></div>${(c.job || 'none') === j.id ? '<em class="offer">CURRENT</em>' : `<button class="btn sm" data-cjob="${j.id}">Take it</button>`}</div>`).join('')}</div>
      <div class="card"><h4>SPEND IT</h4><h4 class="shop-h">BOOSTS (temporary)</h4>${COL_SHOP.filter((i) => i.kind === 'boost').map(row).join('')}<h4 class="shop-h">UPGRADES (permanent)</h4>${COL_SHOP.filter((i) => i.kind === 'perm').map(row).join('')}<h4 class="shop-h">LIFE</h4>${COL_SHOP.filter((i) => i.kind === 'life').map(row).join('')}
        ${C.boosts.length ? `<p>Active boosts: ${C.boosts.map((b) => b.name + ' (' + b.games + ')').join(', ')}</p>` : ''}</div></div>`;
  },
};
