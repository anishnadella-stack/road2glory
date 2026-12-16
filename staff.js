'use strict';
// =====================================================================
//  YOUR TEAM (career mode): agents, managers, advisors, marketing and PR in the NFL;
//  an NIL agent, tutor, trainer and media coach in college. Each hire has a real effect,
//  costs a fee (a share of pay or a flat yearly retainer) and can be fired any time.
// =====================================================================
const STAFF = {
  NFL: [
    { id: 'agent', slot: 'agent', name: 'Agent · standard', fee: 0.03, d: 'Negotiates your deals. +6% on contract offers; better odds when you ask for market value.', fx: { offer: 0.06, neg: 0.1 } },
    { id: 'agent2', slot: 'agent', name: 'Agent · power broker', fee: 0.03, hire: 0.4, d: 'Top agency. +12% on offers, much better odds on big asks, opens extra endorsement deals.', fx: { offer: 0.12, neg: 0.22, endorse: 0.15 } },
    { id: 'manager', slot: 'manager', name: 'Business manager', retainer: 0.12, d: 'Runs your calendar and appearances: +4 energy every week, +1 Brand a week.', fx: { energy: 4, brand: 1 } },
    { id: 'advisor', slot: 'advisor', name: 'Financial advisor', retainer: 0.08, d: 'Invests your cash: about +5% a season on money you hold, and keeps more of each check (+3% take-home).', fx: { invest: 0.05, take: 0.03 } },
    { id: 'marketing', slot: 'marketing', name: 'Marketing rep', fee: 0.1, d: 'Gets you endorsements: +35% endorsement income (takes 10% of it).', fx: { endorse: 0.35 } },
    { id: 'pr', slot: 'pr', name: 'PR representative', retainer: 0.1, d: 'Handles the media: your Brand never drops more than 1 point in a week.', fx: { brandFloor: 1 } },
  ],
  COL: [
    { id: 'nilagent', slot: 'agent', name: 'NIL agent', fee: 0.1, d: 'Finds and negotiates NIL deals: +25% on NIL income (takes 10%).', fx: { nil: 0.25 } },
    { id: 'tutor', slot: 'tutor', name: 'Academic tutor', retainer: 2400, d: 'Time management and study halls: +3 energy every week.', fx: { energy: 3 } },
    { id: 'ptrain', slot: 'trainer', name: 'Personal skills trainer', retainer: 6000, d: 'Off-day position work: +1 skill point every week.', fx: { sp: 1 } },
    { id: 'media', slot: 'pr', name: 'Media coach', retainer: 1500, d: 'Interview prep and social media: +1 Brand every week.', fx: { brand: 1 } },
  ],
  list(C) { return C.level === 'nfl' ? this.NFL : this.COL; },
  hired(C) { const k = C.level === 'nfl' ? C.pro : C.col; return k ? (k.staff = k.staff || {}) : {}; },
  fx(C, key) { const H = this.hired(C); let v = 0; for (const s in H) { const it = this.list(C).find((x) => x.id === H[s]); if (it && it.fx[key]) v += it.fx[key]; } return v; },
  money(C, v) { return C.level === 'nfl' ? NFL.money(v) : NIL.fmt(v); },
  hire(C, id) {
    const it = this.list(C).find((x) => x.id === id); if (!it) return; const H = this.hired(C), k = C.level === 'nfl' ? C.pro : C.col;
    const cost = it.hire || 0; const cash = C.level === 'nfl' ? k.cash : (k.cash || 0);
    if (cost && cash < cost) return UI.toast('Not enough cash for the signing fee');
    if (cost) { if (C.level === 'nfl') k.cash -= cost; else k.cash -= cost; }
    H[it.slot] = it.id; CAREER.news(`<b>Your team:</b> hired a ${it.name.toLowerCase()}.`); SAVE.autosave(C);
  },
  fire(C, slot) { const H = this.hired(C); const it = this.list(C).find((x) => x.id === H[slot]); delete H[slot]; if (it) CAREER.news(`<b>Your team:</b> parted ways with your ${it.name.toLowerCase()}.`); SAVE.autosave(C); },
  // weekly effects + retainers (called from the weekly pay/plan step)
  week(C) {
    const H = this.hired(C), k = C.level === 'nfl' ? C.pro : C.col, L = C.life; if (!k) return;
    const e = this.fx(C, 'energy'), b = this.fx(C, 'brand'), sp = this.fx(C, 'sp'); if (e) L.energy += e; if (b) L.brand += b; if (sp) C.player.sp = (C.player.sp || 0) + sp;
    let ret = 0; for (const s in H) { const it = this.list(C).find((x) => x.id === H[s]); if (it && it.retainer) ret += it.retainer / (C.level === 'nfl' ? 18 : 13); }
    if (ret) { k.cash = (k.cash || 0) - ret; k.staffPaid = (k.staffPaid || 0) + ret; }
  },
  // what Your Team costs per week, itemized (retainers + fees on the money they touch) — shown in WEEKLY OUT
  weekly(C, inc) {
    const H = this.hired(C), nfl = C.level === 'nfl', items = [];
    for (const s in H) { const it = this.list(C).find((x) => x.id === H[s]); if (!it) continue;
      if (it.retainer) items.push({ name: it.name, amt: it.retainer / (nfl ? 18 : 13) });
      if (it.fee) { const base = it.id === 'marketing' ? (C.pro && C.pro.endorse ? C.pro.endorse / 18 : 0) : it.slot === 'agent' ? (nfl ? (inc.salary || 0) : (inc.nil || 0) * (1 + (it.fx.nil || 0))) : 0; if (base) items.push({ name: it.name + ' (' + Math.round(it.fee * 100) + '%)', amt: base * it.fee }); }
    }
    return { items, total: items.reduce((a, x) => a + x.amt, 0) };
  },
  season(C) { // advisor returns at season end
    const k = C.level === 'nfl' ? C.pro : C.col, r = this.fx(C, 'invest'); if (k && r && k.cash > 0) { const g = k.cash * r * U.rand(0.4, 1.6); k.cash += g; CAREER.news(`<b>Financial advisor:</b> your portfolio returned ${this.money(C, g)} this season.`); }
  },
  tab(C) {
    const H = this.hired(C), L = this.list(C), nfl = C.level === 'nfl', slots = [...new Set(L.map((x) => x.slot))];
    return `<div class="card"><h4>YOUR TEAM · ${nfl ? 'REPRESENTATION & MANAGEMENT' : 'SUPPORT STAFF'}</h4><p class="dim">Each hire works every week. Fees come out of the money they touch; retainers come out of your cash each week. Cash: <b>${this.money(C, nfl ? C.pro.cash : C.col.cash || 0)}</b>${(nfl ? C.pro.staffPaid : C.col.staffPaid) ? ' · paid to staff so far: ' + this.money(C, nfl ? C.pro.staffPaid : C.col.staffPaid) : ''}</p>
      <div class="staff-grid">${slots.map((s) => { const cur = L.find((x) => x.id === H[s]); return `<div class="staff-slot"><div class="kicker">${s.toUpperCase()}</div>${cur ? `<b>${U.esc(cur.name)}</b><p>${U.esc(cur.d)}</p><button class="btn ghost sm" data-staff-fire="${s}">Let go</button>` : '<p class="dim">Nobody hired</p>'}
        ${L.filter((x) => x.slot === s && x.id !== H[s]).map((x) => `<div class="staff-opt"><b>${U.esc(x.name)}</b><small>${U.esc(x.d)}</small><em>${x.fee ? Math.round(x.fee * 100) + '% fee' : ''}${x.retainer ? this.money(C, x.retainer) + '/yr' : ''}${x.hire ? ' · ' + this.money(C, x.hire) + ' to sign' : ''}</em><button class="btn sm" data-staff-hire="${x.id}">Hire</button></div>`).join('')}</div>`; }).join('')}</div></div>`;
  },
};
