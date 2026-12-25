'use strict';
// =====================================================================================================================
//  WEEK (v41) — the career week as the centre of Road to Glory: game-week hub, weekly agenda (Mon–Sun), activity
//  details, decisions, week progress and the week-in-review. Presentation over the systems the game already has:
//    · hours, effects and previews come from C.plan and RTGUI.FX (the exact functions processWeek applies)
//    · one-off activities are the real ones: extra reps (C.week.drill), weight room (C.week.lifted), the position battle
//      (BATTLE), story decisions (C.story.queue → CAREER.showStory / CUTSCENE)
//    · the day-by-day calendar lays the same weekly hours out over the days before the game; it is a picture of the
//      plan, not a second simulation (nothing is applied per day)
//  Save fields added (all optional, created on first use, never required by older code):
//    C.wk         this week's ledger { key, lv, y, gi, start (snapshot), locked, drill, lifted, viewed }
//    C.weekRecap  last week's review { … } and C.weekRecapSeen
//    C.decLog     the last 40 decisions { t, c, r, key }
// =====================================================================================================================
const WEEK = {
  DAYS: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
  DAYN: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  SLOTS: [['am', 'Morning'], ['mid', 'Midday'], ['pm', 'Afternoon'], ['eve', 'Evening']],
  // activity catalogue: category, time slot, colour and copy. Effects are never written here — they are computed from FX.
  ACT: {
    train: { cat: 'Practice', slot: 'pm', col: '#f2c14e', ic: 'train', days: [1, 1, 1, 1, 0.5],
      d: { hs: 'Practice reps, position drills and conditioning with the CBC staff.', college: 'Position drills, team periods and strength work with the college staff.', nfl: 'Walkthroughs, position periods and team install with the coaching staff.' } },
    film: { cat: 'Preparation', slot: 'mid', col: '#5ab0ff', ic: 'film', days: [1, 1, 1, 1, 0.3],
      d: { hs: 'Opponent tendencies and your last game, with your position coach.', college: 'Opponent breakdown and self-scout in the position room.', nfl: 'Opponent breakdown, game plan and self-scout with your position coach.' } },
    study: { cat: 'Academics', slot: 'am', col: '#b28cff', ic: 'study', days: [1, 1, 1, 1, 0.5],
      d: { hs: 'Class, homework and study hall.', college: 'Class, study hall and tutoring sessions.' } },
    recruit: { cat: 'Recruiting', slot: 'eve', col: '#ff8a5c', ic: 'phone', days: [0.5, 1, 1, 1, 0],
      d: { hs: 'Calls, messages and meetings with college coaching staffs.' } },
    brand: { cat: 'Brand', slot: 'eve', col: '#ff6fae', ic: 'brand', days: [0.4, 1, 1, 0.6, 0],
      d: { college: 'NIL content, appearances and social media.', nfl: 'Endorsement shoots, appearances and media.' } },
    team: { cat: 'Team', slot: 'mid', col: '#3ddc84', ic: 'team', days: [0.6, 1, 0.6, 1, 0.4],
      d: { college: 'Team meals, leadership group and time with your coaches.', nfl: 'Position-group dinners, community events and time with your coaches.' } },
    rest: { cat: 'Recovery', slot: 'eve', col: '#5ee0e6', ic: 'rest', days: [0.5, 0.5, 0.5, 0.6, 1, 0, 1],
      d: { hs: 'Sleep, treatment, cold tub and a lighter load.', college: 'Treatment, sleep and recovery work with the training staff.', nfl: 'Treatment, sleep, massage and recovery sessions.' } },
    family: { cat: 'Personal', slot: 'eve', col: '#ffd27a', ic: 'home', days: [0.4, 0.4, 0.4, 0.4, 0.6, 0, 1],
      d: { nfl: 'Time away from the facility with family and friends.' } },
  },
  // ------------------------------------------------------------------ icons (inline SVG, original)
  icon(k, s) {
    const P = {
      train: '<path d="M4 9h3v6H4zM17 9h3v6h-3zM7 11h10v2H7z"/>', film: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M10 9l5 3-5 3z" fill="#0b1020"/>',
      study: '<path d="M4 5h7a2 2 0 012 2v12a3 3 0 00-3-2H4zM20 5h-5a2 2 0 00-2 2v12a3 3 0 013-2h4z"/>', phone: '<path d="M7 3h4l1 5-2.5 1.5a11 11 0 005 5L16 12l5 1v4a2 2 0 01-2 2A16 16 0 015 5a2 2 0 012-2z"/>',
      brand: '<rect x="4" y="7" width="16" height="12" rx="2"/><circle cx="12" cy="13" r="3.4" fill="#0b1020"/><rect x="8" y="4" width="8" height="3" rx="1"/>', team: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 19a6 6 0 0112 0zM10 19a6 6 0 0112 0z"/>',
      rest: '<path d="M20 15A8 8 0 019 4a8 8 0 1011 11z"/>', home: '<path d="M3 11l9-7 9 7v9h-6v-5H9v5H3z"/>', game: '<ellipse cx="12" cy="12" rx="9" ry="5.5" transform="rotate(-35 12 12)"/><path d="M9 15l6-6M10 11l1 1M12 9l1 1M13 13l1 1" stroke="#0b1020" stroke-width="1.4"/>',
      drill: '<path d="M12 2l2.4 6.6H21l-5.4 4 2 6.6L12 15.3 6.4 19.2l2-6.6L3 8.6h6.6z"/>', lift: '<path d="M2 10h2v4H2zM20 10h2v4h-2zM5 8h3v8H5zM16 8h3v8h-3zM8 11h8v2H8z"/>', decide: '<path d="M4 4h16v11H9l-5 4z"/>', battle: '<path d="M5 3l6 6-2 2-6-6zM19 3l-6 6 2 2 6-6zM8 13l3 3-5 5-3-3zM16 13l-3 3 5 5 3-3z"/>',
      check: '<path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" stroke-width="3"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/>', review: '<path d="M4 4h16v16H4z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8 14l3 3 5-7" fill="none" stroke="currentColor" stroke-width="2.2"/>',
      energy: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', trust: '<path d="M12 21l-8-8a5 5 0 017-7l1 1 1-1a5 5 0 017 7z"/>', gpa: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>', chem: '<circle cx="7" cy="12" r="3"/><circle cx="17" cy="12" r="3"/><path d="M10 12h4" stroke="currentColor" stroke-width="2"/>', sp: '<path d="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z"/>',
    };
    return `<svg class="wk-ic" viewBox="0 0 24 24" width="${s || 22}" height="${s || 22}" fill="currentColor" aria-hidden="true">${P[k] || P.drill}</svg>`;
  },
  esc(s) { return RTGUI.esc(s); },
  // ------------------------------------------------------------------ the week's identity and ledger
  key(C) { const s = C.season || {}, y = C.level === 'nfl' ? s.year : C.level === 'college' ? C.calYear : (typeof HSDEPTH !== 'undefined' ? HSDEPTH.year(C) : 0); return (C.level || 'hs') + '|' + y + '|' + (s.gi || 0) + (s.over ? '|over' : ''); },
  label(C, gi) { const s = C.season || {}, g = s.schedule && s.schedule[gi == null ? s.gi : gi]; return g ? g.label : 'Offseason'; },
  // keep the ledger in step with the career: when the week has moved on, close the old one into a review
  sync(C) {
    if (!C || !C.season || !C.life || !C.player) return null;
    const k = this.key(C), W = C.wk;
    if (W && W.key === k) { if (C.week) { if (C.week.drill) W.drill = true; if (C.week.lifted) W.lifted = true; } W.plan = Object.assign({}, C.plan); return W; }
    if (W && W.start) { try { this.close(C, W); } catch (e) { console.warn('week review', e); } }
    const s = C.season;
    C.wk = { key: k, lv: C.level || 'hs', gi: s.gi || 0, y: k.split('|')[1], start: RTGUI.snap(C), locked: false, drill: !!(C.week && C.week.drill), lifted: !!(C.week && C.week.lifted), plan: Object.assign({}, C.plan), viewed: 0 };
    return C.wk;
  },
  close(C, W) {
    const s = C.season, sameSeason = W.lv === (C.level || 'hs') && String(W.y) === String(this.key(C).split('|')[1]);
    const games = [];
    if (sameSeason && s.schedule) for (let i = W.gi; i < Math.min(s.schedule.length, (s.over ? s.schedule.length : s.gi)); i++) { const g = s.schedule[i]; if (g && g.res) games.push(this.gameLine(C, g, i)); }
    const after = RTGUI.snap(C), A = RTGUI.L(C), lv = W.lv;
    const rows = (A.lvl === lv ? A.rows : []).map(([k, n]) => ({ k, n, h: (W.plan || {})[k] || 0 }));
    const decisions = (C.decLog || []).filter((d) => d.key === W.key);
    C.weekRecap = { key: W.key, lv, label: games.length > 1 ? games[0].label + ' – ' + games[games.length - 1].label : games.length ? games[0].label : this.labelFromKey(W), games, rows, planUsed: rows.reduce((a, r) => a + r.h, 0), planMax: A.lvl === lv ? A.planMax : null,
      locked: !!W.locked, drill: !!W.drill, lifted: !!W.lifted, decisions, before: W.start, after, at: Date.now() };
    C.weekRecapSeen = false;
  },
  labelFromKey(W) { return 'Week ' + ((W.gi || 0) + 1); },
  gameLine(C, g, i) {
    const r = g.res || {}, A = RTGUI.L(C), G = A.games[i] || {};
    return { label: g.label, bye: !!(r.bye || G.bye), opp: G.opp ? G.opp.short : '', home: !!g.home, w: !!r.w, us: r.us, them: r.them, grade: r.grade != null ? r.grade : null };
  },
  // ------------------------------------------------------------------ the calendar
  gameDow(A, g) {
    if (!g || g.bye) return -1;
    if (A.lvl === 'hs') return 4;
    if (A.lvl === 'college') return 5;
    const sg = A.s.schedule[g.i] || {}, pr = String(sg.prime || '').toUpperCase();
    return /TNF|THU/.test(pr) ? 3 : /MNF|MON/.test(pr) ? 0 : 6;
  },
  // the 7 days shown: Mon–Sun (NFL weeks start the day after the game: Tue–Mon for Monday night, Fri–Thu for Thursday)
  order(A, gd) { if (A.lvl !== 'nfl' || gd < 0) return [0, 1, 2, 3, 4, 5, 6]; const st = (gd + 1) % 7; return Array.from({ length: 7 }, (_, i) => (st + i) % 7); },
  // lay the plan's hours over the days before kickoff (largest-remainder rounding, so every hour appears exactly once)
  layout(C, A) {
    const g = A.next, gd = this.gameDow(A, g), ord = this.order(A, gd), gi = gd < 0 ? 7 : ord.indexOf(gd);
    const days = ord.map((dw, i) => ({ dw, i, name: this.DAYS[dw], full: this.DAYN[dw], kind: gd < 0 ? (i < 5 ? 'prep' : 'off') : i < gi ? 'prep' : i === gi ? 'game' : 'after', blocks: [] }));
    const prep = days.filter((d) => d.kind === 'prep'), after = days.filter((d) => d.kind === 'after' || d.kind === 'off');
    for (const [k] of A.rows) {
      const h = (C.plan || {})[k] || 0; if (!h) continue; const a = this.ACT[k] || {}, pref = a.days || [1, 1, 1, 1, 1];
      // recovery and personal time also land after the game / on the off days
      const pool = (k === 'rest' || k === 'family') && after.length ? prep.concat(after) : prep; if (!pool.length) continue;
      const w = pool.map((d, j) => { const idx = d.kind === 'prep' ? Math.min(j, pref.length - 1) : pref.length - 1; return Math.max(0.05, pref[idx] != null ? pref[idx] : 0.3); });
      const tot = w.reduce((x, y) => x + y, 0), raw = w.map((x) => h * x / tot), base = raw.map(Math.floor); let left = h - base.reduce((x, y) => x + y, 0);
      raw.map((x, j) => [x - base[j], j]).sort((p, q) => q[0] - p[0]).forEach(([, j]) => { if (left > 0) { base[j]++; left--; } });
      pool.forEach((d, j) => { if (base[j]) d.blocks.push({ k, h: base[j], slot: a.slot || 'pm' }); });
    }
    for (const d of days) d.blocks.sort((p, q) => this.SLOTS.findIndex((s) => s[0] === p.slot) - this.SLOTS.findIndex((s) => s[0] === q.slot));
    return { days, gd, g };
  },
  // ------------------------------------------------------------------ what's on this week (real one-off activities)
  items(C, A) {
    const W = C.wk || {}, out = [], wk = C.week || {}, q = (C.story && C.story.queue) || [];
    const titles = q.map((id) => { try { const sc = typeof id === 'string' ? (CAREER.scene(id) || (typeof COLLEGE !== 'undefined' && COLLEGE.scene(id)) || (typeof NFL !== 'undefined' && NFL.scene(id))) : null; return sc ? String(sc.t || '').replace(/<[^>]+>/g, '') : (id && id.pool ? 'Decision' : 'Decision'); } catch (e) { return 'Decision'; } });
    out.push({ id: 'plan', ic: 'lock', t: 'Weekly agenda', sub: W.locked ? 'Plan locked in' : 'Review and lock in your hours', done: !!W.locked, req: true, act: 'data-tab="plan"' });
    if (q.length) out.push({ id: 'decide', ic: 'decide', t: q.length === 1 ? 'A decision is waiting' : q.length + ' decisions waiting', sub: titles.filter(Boolean).slice(0, 2).join(' · '), done: false, req: true, act: 'data-act="decide"', hot: true });
    else if ((C.decLog || []).some((d) => d.key === W.key)) out.push({ id: 'decide', ic: 'decide', t: 'Decisions', sub: (C.decLog || []).filter((d) => d.key === W.key).length + ' made this week', done: true });
    if (typeof BATTLE !== 'undefined' && BATTLE.pending && BATTLE.pending(C)) out.push({ id: 'battle', ic: 'battle', t: 'Position battle', sub: 'Competition period before the game', done: false, req: true, act: 'data-act="comp"', hot: true });
    out.push({ id: 'drill', ic: 'drill', t: 'Extra reps', sub: wk.drill || W.drill ? 'Done this week' : 'Optional drill · once a week', done: !!(wk.drill || W.drill), act: wk.drill ? '' : 'data-act="drill"' });
    out.push({ id: 'lift', ic: 'lift', t: 'Weight room', sub: wk.lifted || W.lifted ? 'Done this week' : 'Optional lift · once a week', done: !!(wk.lifted || W.lifted), act: 'data-tab="player"' });
    return out;
  },
  progress(C, A) {
    const it = this.items(C, A), req = it.filter((x) => x.req), done = it.filter((x) => x.done).length;
    const next = it.find((x) => x.req && !x.done) || null;
    return { it, req, done, total: it.length, next, gameReady: !it.some((x) => x.req && !x.done) };
  },
  // ------------------------------------------------------------------ effects: per-hour marginal values from FX (exact)
  marg(C, k) {
    const p = Object.assign({}, C.plan), f0 = RTGUI.fx(C, p); p[k] = (p[k] || 0) + 1; const f1 = RTGUI.fx(C, p);
    const p2 = Object.assign({}, C.plan); p2[k] = Math.max(0, (p2[k] || 0) - 1); const fm = RTGUI.fx(C, p2);
    return { f0, f1, fm };
  },
  // what an activity does, in words built from the real effect functions
  effects(C, A, k) {
    const h = (C.plan || {})[k] || 0, { f0, f1 } = this.marg(C, k), ben = [], cost = [], sys = [];
    const d = (a, b) => (f1[a] || 0) - (f0[a] || 0);
    const pushD = (label, key, dp, unit, invert, sysName) => { const v = d(key); if (Math.abs(v) < 1e-9) return; (((v > 0) !== !!invert) ? ben : cost).push(`${label} ${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(dp)}${unit || ''} per extra hour`); if (sysName && !sys.includes(sysName)) sys.push(sysName); };
    // skill points are whole numbers per week: report the weekly total instead of a fractional marginal
    const spRate = k === 'train' ? (A.lvl === 'hs' ? 0.38 : A.lvl === 'college' ? 0.3 : 0.28) : k === 'film' ? (A.lvl === 'hs' ? 0.12 : A.lvl === 'college' ? 0.1 : 0.08) : 0;
    if (spRate) { ben.push(`Skill points: about ${spRate.toFixed(2)} per hour (this week's plan: +${f0.sp} SP total)`); sys.push('Skill points'); }
    pushD('Energy', 'energy', 1, '', false, 'Energy');
    if (A.lvl !== 'nfl') pushD('GPA', 'gpa', 3, '', false, 'GPA');
    pushD('Brand', 'brand', 1, '', false, 'Brand');
    if (f0.chem != null) pushD('Chemistry', 'chem', 1, '', false, 'Chemistry');
    pushD('Coach trust', 'trust', 2, '', false, 'Coach trust');
    if (k === 'film') { ben.push(`+${f0.film} Awareness next game at ${h} hrs (0.8 per hour)`); if (!sys.includes('Awareness (next game)')) sys.push('Awareness (next game)'); if (!sys.includes('Coach trust')) sys.push('Coach trust'); }
    if (k === 'recruit') { ben.push('+0.35 interest per hour each week at your top 8 schools'); sys.push('Recruiting interest'); }
    const req = []; let reqTxt = '';
    if (k === 'film') { const need = A.lvl === 'nfl' ? 3 : 2, pen0 = A.lvl === 'hs' ? 4 : A.lvl === 'college' ? 5 : 6, pen1 = A.lvl === 'hs' ? 1.5 : 2; reqTxt = `${need}+ hours expected: 0 hours costs Coach Trust −${pen0}, ${A.lvl === 'nfl' ? '1–2' : '1'} hour${A.lvl === 'nfl' ? 's' : ''} −${pen1}`; req.push(h >= need); }
    if (k === 'study' && A.lvl === 'college') { reqTxt = 'Keep your GPA at 2.0 or higher to stay eligible to play'; req.push(C.life.gpa + f0.gpa >= 2.0); }
    if (k === 'study' && A.lvl === 'hs') { reqTxt = 'NCAA eligibility needs a 2.3 core GPA; academic schools want more'; req.push(C.life.gpa + f0.gpa >= 2.3); }
    const base = k === 'study' ? (A.lvl === 'hs' ? 4 : 5) : k === 'team' ? 3 : null;
    if (base != null) cost.push(`Fewer than ${base} hours ${k === 'study' ? 'lowers your GPA' : 'lowers chemistry'} (break-even at ${base})`);
    if (k === 'brand') cost.push(`Brand fades by ${A.lvl === 'nfl' ? '1.4' : '1.2'} a week with no hours`);
    if (k === 'train' && h === 0) cost.push('No training hours: no skill points from practice this week');
    return { ben, cost, sys, reqTxt, reqMet: req.length ? req.every(Boolean) : null, h, tot: f0 };
  },
  // ------------------------------------------------------------------ meters (real values, with tiers)
  tierE(e) { return e >= 80 ? ['FRESH', 'up'] : e >= 60 ? ['READY', ''] : e >= 35 ? ['TIRED', 'warn'] : ['WORN DOWN', 'hot']; },
  tierG(g, lv) { const min = lv === 'college' ? 2.0 : 2.3; return g >= 3.5 ? ['HONOR ROLL', 'up'] : g >= 2.8 ? ['GOOD STANDING', ''] : g >= min ? ['AT RISK', 'warn'] : [lv === 'college' ? 'INELIGIBLE' : 'ELIGIBILITY WARNING', 'hot']; },
  tierB(b) { return b >= 75 ? ['STAR', 'up'] : b >= 50 ? ['RISING', ''] : b >= 25 ? ['LOCAL NAME', ''] : ['UNKNOWN', '']; },
  meters(C, A) {
    const L = C.life, f = RTGUI.fx(C, C.plan), en2 = U.clamp(L.energy + f.energy + (f.jet || 0), 15, 100), out = [];
    const stam = (e) => Math.round(U.clamp(e / 100, 0.55, 1) * 100);
    out.push({ k: 'energy', n: 'Energy', v: Math.round(L.energy), to: Math.round(en2), max: 100, tier: this.tierE(L.energy), sub: `Game-day stamina ${stam(L.energy)}% → ${stam(en2)}%`, marks: [35] });
    if (A.lvl !== 'nfl') { const g2 = U.clamp(L.gpa + f.gpa, 1.5, 4); out.push({ k: 'gpa', n: 'Academics', v: L.gpa.toFixed(2), to: g2.toFixed(2), raw: L.gpa, raw2: g2, max: 4, min: 1.5, tier: this.tierG(L.gpa, A.lvl), sub: A.lvl === 'college' ? 'Below 2.0: ineligible for the next game' : 'Below 2.3: NCAA eligibility warning', marks: [A.lvl === 'college' ? 2.0 : 2.3, 3.5] }); }
    const tPlan = (f.trust || 0) - f.filmPen, [tt, tk] = RTGUI.trustTier(Math.round(L.coachTrust));
    out.push({ k: 'trust', n: 'Coach trust', v: Math.round(L.coachTrust), to: Math.round(U.clamp(L.coachTrust + tPlan, 0, 100)), max: 100, tier: [tt.toUpperCase(), tk], sub: 'Plan effect only · game grade moves it too', marks: [50] });
    if (f.chem != null) out.push({ k: 'chem', n: 'Chemistry', v: Math.round(CAREER.chemOf(C)), to: Math.round(U.clamp(CAREER.chemOf(C) + f.chem, 0, 100)), max: 100, tier: CAREER.chemOf(C) >= 70 ? ['TIGHT', 'up'] : CAREER.chemOf(C) >= 45 ? ['SOLID', ''] : ['DISTANT', 'warn'], sub: 'Counts toward your depth-chart rating', marks: [50] });
    out.push({ k: 'brand', n: 'Brand', v: Math.round(L.brand), to: Math.round(U.clamp(L.brand + f.brand, 0, 100)), max: 100, tier: this.tierB(L.brand), sub: A.lvl === 'hs' ? 'Recruiting profile' : A.lvl === 'college' ? 'Drives NIL offers' : 'Drives endorsement income', marks: [] });
    out.push({ k: 'sp', n: 'Skill points', v: C.player.sp, to: C.player.sp + f.sp, max: null, tier: [`+${f.sp} THIS WEEK`, 'gold'], sub: 'Spend them in My Player', marks: [] });
    return out;
  },
  meterHTML(m, o = {}) {
    const lo = m.min || 0, pct = (x) => U.clamp(((+x) - lo) / ((m.max || 1) - lo) * 100, 0, 100), from = m.raw != null ? m.raw : +m.v, to = m.raw2 != null ? m.raw2 : +m.to, d = to - from;
    const bar = m.max ? `<div class="wk-mbar"><i style="width:${pct(Math.min(from, to)).toFixed(1)}%"></i>${Math.abs(d) > 1e-6 ? `<s class="${d > 0 ? 'up' : 'dn'}" style="left:${pct(Math.min(from, to)).toFixed(1)}%;width:${Math.abs(pct(to) - pct(from)).toFixed(1)}%"></s>` : ''}${(m.marks || []).map((x) => `<u style="left:${pct(x).toFixed(1)}%"></u>`).join('')}</div>` : '';
    return `<div class="wk-meter ${o.cls || ''}" data-meter="${m.k}"><div class="wk-mic">${this.icon(m.k, 20)}<small>${m.n}</small></div><div class="wk-mbody"><div class="wk-mtop"><b class="wk-tier ${m.tier[1]}">${m.tier[0]}</b><span>${m.v} → <b>${m.to}</b>${RTGUI.delta(d, { dp: m.k === 'gpa' ? 2 : 0 })}</span></div>${bar}<small class="wk-msub">${this.esc(m.sub)}</small></div></div>`;
  },
  // ------------------------------------------------------------------ top-of-hub week bar (every career screen)
  bar(C) {
    const A = RTGUI.L(C); if (!A.next || C.phase === 'hs-offseason') return '';
    this.sync(C); const P = this.progress(C, A), g = A.next, L = this.layout(C, A), gdN = L.gd >= 0 ? this.DAYN[L.gd] : '';
    const pct = Math.round(P.done / Math.max(1, P.total) * 100), nx = P.next;
    const vs = g.bye ? 'BYE WEEK' : `${g.home ? 'vs' : '@'} ${this.esc(g.opp.short)}`;
    return `<div class="wk-bar" style="--tc:${A.team.c1}"><div class="wk-bwk"><b>${this.esc(g.label).toUpperCase()}</b><span>${vs}${gdN ? ' · ' + gdN : ''}</span></div>
      <div class="wk-bprog" title="${P.done} of ${P.total} this week"><div class="wk-bsteps">${P.it.map((x) => `<i class="${x.done ? 'on' : x.hot ? 'hot' : ''}" title="${this.esc(x.t)}"></i>`).join('')}</div><small>${P.done}/${P.total} done</small></div>
      <div class="wk-bnext">${nx ? `<small>NEXT</small><button class="btn sm ${nx.hot ? 'gold' : ''}" ${nx.act}>${this.esc(nx.t)}</button>` : `<small>READY</small><button class="btn sm gold" data-act="${A.inProg ? A.acts.resume : g.bye ? A.acts.bye || A.acts.sim : g.play === false ? A.acts.sim : A.acts.play}">${A.inProg ? 'Resume game' : g.bye ? 'Advance bye' : g.play === false ? 'Sim week' : 'Game day'}</button>`}</div></div>`;
  },
  // ------------------------------------------------------------------ HOME: game-week hub (checklist + matchup)
  hub(C, A, heroHTML) {
    this.sync(C); const P = this.progress(C, A), g = A.next;
    if (!g) return heroHTML || RTGUI.nextGameCard(C, A);
    const row = (x) => `<button class="wk-chk ${x.done ? 'done' : ''} ${x.hot ? 'hot' : ''}" ${x.act || 'disabled'}><span class="wk-ci">${this.icon(x.ic, 20)}</span><span class="wk-ct"><b>${this.esc(x.t)}</b><small>${this.esc(x.sub || '')}</small></span><span class="wk-cbox">${x.done ? this.icon('check', 16) : x.req ? '<em>REQ</em>' : ''}</span></button>`;
    const gameRow = g.bye ? '' : `<div class="wk-chk game ${A.inProg ? 'hot' : ''}"><span class="wk-ci">${this.icon('game', 20)}</span><span class="wk-ct"><b>${A.inProg ? 'Game in progress' : 'Play game'}</b><small>${g.home ? 'vs' : '@'} ${this.esc(g.opp.short)}${g.tags.length ? ' · ' + this.esc(g.tags[0][0]) : ''}</small></span><span class="wk-cbox"></span></div>`;
    const recap = this.recapCard(C, A, true);
    return `${recap}<div class="wk-hub"><div class="wk-hl"><div class="wk-hh"><small>${this.esc(A.lvl === 'hs' ? A.year + ' SEASON' : (A.year || '') + ' SEASON')}</small><h3>${this.esc(g.label).toUpperCase()}</h3><span>${P.done}/${P.total} done this week</span></div>
      <div class="wk-chks">${P.it.map(row).join('')}${gameRow}</div></div><div class="wk-hr">${heroHTML || RTGUI.nextGameCard(C, A)}</div></div>`;
  },
  // ------------------------------------------------------------------ THIS WEEK: the weekly agenda
  sel: null, day: null,
  agenda(C) {
    const A = RTGUI.L(C); this.sync(C); const W = C.wk; W.viewed = (W.viewed || 0) + 1;
    const p = C.plan, used = Object.values(p).reduce((a, b) => a + b, 0), left = A.planMax - used, f = RTGUI.fx(C, p), g = A.next;
    if (!this.sel || !A.rows.some(([k]) => k === this.sel)) this.sel = A.rows[0][0];
    const L = this.layout(C, A), P = this.progress(C, A);
    const recap = this.recapCard(C, A, false);
    // header: week, matchup, progress stepper, hours budget
    const stepN = W.locked ? (A.inProg ? 2 : 1) : 0, steps = [['PLAN', 'Set your hours'], ['PREPARE', 'Activities & decisions'], ['GAME DAY', g && !g.bye ? (g.home ? 'vs ' : '@ ') + (g.opp ? g.opp.short : '') : 'Bye'], ['REVIEW', 'Week in review']];
    const head = `<div class="wk-head" style="--tc:${A.team.c1};--tc2:${A.team.c2}"><div class="wk-ht"><small>WEEKLY AGENDA</small><h2>${g ? this.esc(g.label).toUpperCase() : 'OFFSEASON'}</h2>
        <span>${g ? (g.bye ? 'Bye week — no game' : `${g.home ? 'Home vs' : 'Away @'} ${this.esc(g.opp.name)}${L.gd >= 0 ? ' · ' + this.DAYN[L.gd] : ''}`) : ''}</span></div>
      <ol class="wk-steps">${steps.map(([t, s], i) => `<li class="${i < stepN ? 'done' : i === stepN ? 'cur' : ''}"><b>${i < stepN ? this.icon('check', 14) : i + 1}</b><span>${t}<small>${this.esc(s)}</small></span></li>`).join('')}</ol>
      <div class="wk-hours ${left ? 'open' : ''}"><b>${left}</b><small>HOURS<br>LEFT</small><em>${used}/${A.planMax}</em></div></div>`;
    // the calendar
    const today = W.locked ? L.days.findIndex((d) => d.kind === 'game') : L.days.findIndex((d) => d.kind === 'prep');
    const dayCard = (d, i) => {
      const blocks = d.blocks.map((b) => { const a = this.ACT[b.k] || {}, n = (A.rows.find((r) => r[0] === b.k) || [])[1] || b.k; return `<button class="wk-blk ${this.sel === b.k ? 'sel' : ''}" data-wsel="${b.k}" style="--ac:${a.col}"><i>${this.icon(a.ic, 14)}</i><span>${this.esc(n)}</span><b>${b.h}h</b></button>`; }).join('');
      const game = d.kind === 'game' ? `<div class="wk-gd">${this.icon('game', 18)}<b>GAME DAY</b><span>${g.home ? 'vs' : '@'} ${this.esc(g.opp.short)}</span>${g.res ? `<em>${g.res.w ? 'W' : 'L'} ${g.res.us}-${g.res.them}</em>` : ''}</div>` : '';
      const tag = d.kind === 'game' ? 'GAME' : d.kind === 'after' ? 'RECOVERY' : d.kind === 'off' ? 'OFF' : W.locked ? 'LOCKED IN' : 'PLANNED';
      const hrs = d.blocks.reduce((a, b) => a + b.h, 0);
      return `<div class="wk-day ${d.kind} ${i === today ? 'today' : ''} ${this.day === i ? 'open' : ''}"><header><b>${d.name}</b><small>${i === today ? (W.locked ? 'NEXT' : 'TODAY') : tag}</small></header>${game}<div class="wk-blks">${blocks || (d.kind === 'prep' ? '<span class="wk-empty">Free</span>' : d.kind === 'game' ? '' : '<span class="wk-empty">—</span>')}</div>${hrs ? `<footer>${hrs}h</footer>` : ''}</div>`;
    };
    const cal = `<div class="wk-cal">${L.days.map(dayCard).join('')}</div>`;
    // activities + detail
    const effLine = (k) => { const e = this.effects(C, A, k); return e.ben[0] ? e.ben[0].replace(/ per extra hour/, '/hr') : ''; };
    const act = A.rows.map(([k, n, short]) => {
      const a = this.ACT[k] || {}, h = p[k] || 0, e = this.effects(C, A, k), req = e.reqTxt ? (e.reqMet ? 'ok' : 'miss') : '';
      return `<div class="wk-act ${this.sel === k ? 'sel' : ''}" style="--ac:${a.col}"><button class="wk-ab" data-wsel="${k}"><i>${this.icon(a.ic, 22)}</i><span><b>${this.esc(n)}</b><small>${this.esc(a.cat || '')} · ${this.esc(short)}</small></span>${req ? `<em class="wk-req ${req}">${req === 'ok' ? 'REQ ✓' : 'REQ'}</em>` : '<em class="wk-opt">OPT</em>'}</button>
        <div class="wk-step"><button class="wk-sb" data-plan="${k}:-1" ${h <= 0 ? 'disabled' : ''} aria-label="One hour less">−</button><b>${h}<small>h</small></b><button class="wk-sb" data-plan="${k}:1" ${left <= 0 ? 'disabled' : ''} aria-label="One hour more">+</button></div>
        ${this.sel === k ? `<div class="wk-mdet">${this.detail(C, A, k, true)}</div>` : ''}</div>`;
    }).join('');
    const lockBar = `<div class="wk-lockbar ${W.locked ? 'locked' : ''}">${W.locked ? `<span>${this.icon('lock', 18)} <b>Plan locked in</b> · applied after ${g && g.bye ? 'the bye' : 'the game'}</span><button class="btn sm ghost" data-wlock="0">Edit plan</button>` : `<span>${left > 0 ? `<b>${left} hour${left === 1 ? '' : 's'} unplanned</b> — unplanned hours do nothing` : '<b>All hours planned.</b> Lock it in when you are happy.'}</span><button class="btn gold" data-wlock="1">${this.icon('lock', 16)} LOCK IN WEEK PLAN</button>`}</div>`;
    // opportunities (real one-off activities) and decisions
    const ops = P.it.filter((x) => x.id !== 'plan').map((x) => `<button class="wk-op ${x.done ? 'done' : ''} ${x.hot ? 'hot' : ''}" ${x.act || 'disabled'}><i>${this.icon(x.ic, 22)}</i><span><b>${this.esc(x.t)}</b><small>${this.esc(x.sub)}</small></span>${x.done ? `<em class="wk-dn">${this.icon('check', 14)} DONE</em>` : x.req ? '<em class="wk-req miss">REQ</em>' : '<em class="wk-opt">OPT</em>'}</button>`).join('');
    const decided = (C.decLog || []).filter((d) => d.key === W.key);
    const decHTML = decided.length ? `<div class="wk-decs">${decided.map((d) => `<div class="wk-dec"><b>${this.esc(d.t)}</b><span>${this.esc(d.c)}</span>${d.r ? `<small>${this.esc(d.r)}</small>` : ''}</div>`).join('')}</div>` : '';
    const meters = this.meters(C, A).map((m) => this.meterHTML(m)).join('');
    return `<div class="wk">${recap}${head}${cal}
      <div class="wk-grid"><div class="wk-acts"><div class="wk-sec"><h4>ACTIVITIES</h4><small>Tap an activity for details · hours apply after ${g && g.bye ? 'the bye' : 'the game'}</small></div>${act}${lockBar}</div>
        <div class="wk-detail">${this.detail(C, A, this.sel, false)}</div>
        <div class="wk-side"><div class="wk-sec"><h4>METERS</h4><small>Now → after this week's plan</small></div>${meters}
          <div class="wk-sec"><h4>THIS WEEK</h4><small>One-off activities and decisions</small></div><div class="wk-ops">${ops}</div>${decHTML}</div></div></div>`;
  },
  // activity detail: description, time, benefits, tradeoffs, requirement, status, systems affected
  detail(C, A, k, compact) {
    const a = this.ACT[k] || {}, row = A.rows.find((r) => r[0] === k) || [k, k, ''], h = (C.plan || {})[k] || 0, e = this.effects(C, A, k), W = C.wk || {};
    const lay = this.layout(C, A), when = lay.days.filter((d) => d.blocks.some((b) => b.k === k)).map((d) => d.name);
    const slot = (this.SLOTS.find((s) => s[0] === a.slot) || [0, ''])[1];
    const status = W.locked ? ['LOCKED IN', 'up'] : h ? ['PLANNED', ''] : ['NOT SCHEDULED', 'warn'];
    const list = (L, cls) => L.length ? `<ul class="wk-l ${cls}">${L.map((x) => `<li>${this.esc(x)}</li>`).join('')}</ul>` : `<p class="wk-none">${cls === 'ben' ? 'No benefit at the current hours.' : 'No tradeoffs at the current hours.'}</p>`;
    const desc = (a.d && (a.d[A.lvl] || a.d.college || a.d.hs || a.d.nfl)) || '';
    if (compact) return `<p class="wk-desc">${this.esc(desc)}</p><div class="wk-two"><div><h6>BENEFITS</h6>${list(e.ben, 'ben')}</div><div><h6>TRADEOFFS</h6>${list(e.cost, 'cost')}</div></div>${e.reqTxt ? `<p class="wk-reqline ${e.reqMet ? 'ok' : 'miss'}">${e.reqMet ? '✓' : '!'} ${this.esc(e.reqTxt)}</p>` : ''}`;
    return `<section class="wk-dp" style="--ac:${a.col}"><header><i>${this.icon(a.ic, 30)}</i><div><small>${this.esc(a.cat || '')}</small><h3>${this.esc(row[1])}</h3></div><span class="wk-tier ${status[1]}">${status[0]}</span></header>
      <div class="wk-dtrack"><div><small>TIME</small><b>${h} hr${h === 1 ? '' : 's'}</b><em>${when.length ? when.join(' · ') + (slot ? ' · ' + slot.toLowerCase() : '') : 'not on the calendar'}</em></div><div><small>AFFECTS</small><b>${e.sys.length ? this.esc(e.sys.join(' · ')) : '—'}</b><em>${e.sys.length ? 'existing progression systems' : ''}</em></div></div>
      <p class="wk-desc">${this.esc(desc)}</p>
      <div class="wk-two"><div><h6>BENEFITS</h6>${list(e.ben, 'ben')}</div><div><h6>TRADEOFFS</h6>${list(e.cost, 'cost')}</div></div>
      ${e.reqTxt ? `<p class="wk-reqline ${e.reqMet ? 'ok' : 'miss'}">${e.reqMet ? '✓ Requirement met' : '! Requirement not met'} — ${this.esc(e.reqTxt)}</p>` : '<p class="wk-reqline opt">Optional — no requirement</p>'}
      <footer><span>ACTION</span><div class="wk-step big"><button class="wk-sb" data-plan="${k}:-1" ${h <= 0 ? 'disabled' : ''}>−</button><b>${h}<small>h</small></b><button class="wk-sb" data-plan="${k}:1" ${(Object.values(C.plan).reduce((x, y) => x + y, 0)) >= A.planMax ? 'disabled' : ''}>+</button></div><span class="wk-cost">${this.icon('energy', 14)} ${h ? 'Uses ' + h + ' of ' + A.planMax + ' weekly hours' : 'Uses no hours'}</span></footer></section>`;
  },
  // ------------------------------------------------------------------ WEEK IN REVIEW
  recapCard(C, A, small) {
    const R = C.weekRecap; if (!R || C.weekRecapSeen) return '';
    const b = R.before || {}, a = R.after || {}, ch = [];
    const add = (n, x, y, dp, inv) => { if (x == null || y == null || isNaN(x) || isNaN(y)) return; ch.push([n, dp ? (+x).toFixed(dp) : Math.round(x), dp ? (+y).toFixed(dp) : Math.round(y), y - x, dp, inv]); };
    add('Overall', b.ovr, a.ovr); add('Skill points', b.sp, a.sp); add('Coach trust', b.tr, a.tr); add('Energy', b.en, a.en); if (R.lv !== 'nfl') add('GPA', b.gpa, a.gpa, 2); add('Brand', b.br, a.br); add('Chemistry', b.ch, a.ch);
    const depth = b.d && a.d && b.d !== a.d ? `<div class="wk-rv-depth">Depth chart: <b>${this.esc(b.d)}</b> → <b>${this.esc(a.d)}</b></div>` : '';
    const games = R.games.map((g) => g.bye ? `<div class="wk-rg bye"><b>${this.esc(g.label)}</b><span>Bye</span></div>` : `<div class="wk-rg ${g.w ? 'w' : 'l'}"><b>${this.esc(g.label)}</b><span>${g.home ? 'vs' : '@'} ${this.esc(g.opp)}</span><em>${g.w ? 'W' : 'L'} ${g.us}-${g.them}</em>${g.grade != null ? `<small>Grade ${g.grade} · ${CAREER.letter(g.grade)}</small>` : ''}</div>`).join('');
    const sched = R.rows.filter((r) => r.h).map((r) => `<li class="done">${this.icon('check', 12)} ${this.esc(r.n)} · ${r.h}h <small>applied</small></li>`).join('')
      + (R.planMax && R.planUsed < R.planMax ? `<li class="miss">✕ ${R.planMax - R.planUsed} hour${R.planMax - R.planUsed === 1 ? '' : 's'} left unplanned</li>` : '')
      + `<li class="${R.drill ? 'done' : 'miss'}">${R.drill ? this.icon('check', 12) : '✕'} Extra reps ${R.drill ? '' : '<small>skipped</small>'}</li><li class="${R.lifted ? 'done' : 'miss'}">${R.lifted ? this.icon('check', 12) : '✕'} Weight room ${R.lifted ? '' : '<small>skipped</small>'}</li>`;
    const decs = R.decisions.length ? R.decisions.map((d) => `<li><b>${this.esc(d.t)}</b> — ${this.esc(d.c)}${d.r ? ` <small>${this.esc(d.r)}</small>` : ''}</li>`).join('') : '<li class="dim">No decisions this week</li>';
    const nx = A.next, nextTxt = nx ? (nx.bye ? `${this.esc(nx.label)} · Bye week` : `${this.esc(nx.label)} · ${nx.home ? 'vs' : '@'} ${this.esc(nx.opp.name)}`) : 'Season complete';
    const chg = ch.map(([n, x, y, d, dp]) => `<div class="wk-rc"><small>${n}</small><b>${x} → ${y}</b>${RTGUI.delta(d, { dp: dp || 0 })}</div>`).join('');
    return `<section class="wk-rv ${small ? 'sm' : ''}" style="--tc:${A.team.c1}"><header><div><small>WEEK IN REVIEW</small><h3>${this.esc(R.label).toUpperCase()}</h3></div>${games ? `<div class="wk-rgs">${games}</div>` : ''}</header>
      <div class="wk-rv-b"><div><h6>SCHEDULED &amp; COMPLETED</h6><ul class="wk-rl">${sched}</ul></div><div><h6>DECISIONS</h6><ul class="wk-rl dec">${decs}</ul></div><div><h6>WHAT CHANGED</h6><div class="wk-rcs">${chg}</div>${depth}</div></div>
      <footer><span><small>UP NEXT</small><b>${nextTxt}</b></span><button class="btn gold" data-wrecap="seen">${nx ? 'START ' + this.esc(nx.label).toUpperCase() : 'CONTINUE'} ▸</button></footer></section>`;
  },
  // ------------------------------------------------------------------ clicks (wired from CAREER.hubClick, shared by every level)
  click(C, d, hub) {
    if (d.wsel) { this.sel = d.wsel; hub('plan'); requestAnimationFrame(() => { const el = document.querySelector('.wk-act.sel') || document.querySelector('.wk-dp'); if (el && window.innerWidth < 900) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }); return true; }
    if (d.wlock != null) { this.sync(C); C.wk.locked = d.wlock === '1'; SAVE.autosave(C); if (C.wk.locked) UI.toast('Week plan locked in'); hub('plan'); return true; }
    if (d.wrecap) { C.weekRecapSeen = true; SAVE.autosave(C); hub(); return true; }
    if (d.act === 'decide') { CAREER.showStory(() => hub()); return true; }
    return false;
  },
  // decisions: CUTSCENE reports every choice here
  logDecision(C, title, choice, result) {
    if (!C || !C.player) return; this.sync(C); C.decLog = C.decLog || [];
    C.decLog.push({ t: String(title || '').replace(/<[^>]+>/g, ''), c: String(choice || '').replace(/<[^>]+>/g, ''), r: result ? String(result).replace(/<[^>]+>/g, '') : '', key: C.wk ? C.wk.key : this.key(C) });
    if (C.decLog.length > 40) C.decLog.splice(0, C.decLog.length - 40);
  },
};
