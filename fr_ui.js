'use strict';
// =====================================================================
//  FRANCHISE UI — EA-style dark sports interface: team-colored header, tab bar,
//  player cards with portraits, tables, and cinematic scenes for big moments.
// =====================================================================
const FRUI = {
  tab: 'home', sub: null,
  $(id) { return document.getElementById(id); },
  crest(t, sz = 44) { return t ? BRANDING.logo(t, sz) : ''; },
  face(p, sz = 44, helmet) { const t = FR.T(p.team); return `<span class="pface" style="width:${sz}px;height:${sz * 1.2}px">${APPEAR.player(p.ap, { c1: t ? t.c1 : '#3a3f4a', c2: t ? t.c2 : '#ddd', num: p.num, w: p.wt, hin: p.ht, pos: p.pos, name: p.ln, size: sz, helmet })}</span>`; },
  stars(n) { return '<span class="stars">' + '★'.repeat(n) + '<i>' + '★'.repeat(Math.max(0, 5 - n)) + '</i></span>'; },
  ovrC(o) { return o >= 90 ? 'o90' : o >= 80 ? 'o80' : o >= 70 ? 'o70' : o >= 60 ? 'o60' : 'o50'; },
  ovr(o) { return `<b class="ovr ${this.ovrC(o)}">${o}</b>`; },
  potL(p) { const v = p.pot; return v >= 92 ? 'A+' : v >= 87 ? 'A' : v >= 82 ? 'B+' : v >= 77 ? 'B' : v >= 72 ? 'C+' : v >= 66 ? 'C' : 'D'; },
  dev(p) { const d = FRD.DEV[p.dev] || FRD.DEV.N; return `<span class="dev" style="--c:${d.c}">${d.n}</span>`; },
  cls(p) { if (!p.yr) return p.age; const n = ['', 'FR', 'SO', 'JR', 'SR', 'SR'][p.yr] || 'GR'; return (p.rs ? 'RS ' : '') + n; },
  // ------------------------------------------------------------------ entry & setup
  entry() {
    UI.render(`<div class="fr-entry"><div class="fe-bg"></div><div class="fe-in">
      <div class="kicker">ROAD TO GLORY · FRANCHISE</div><h1>BUILD A<br>DYNASTY</h1>
      <div class="fe-grid">
        <button class="fe-card hero" data-m="cu"><i>🌐</i><b>CONNECTED UNIVERSE</b><span>College and the NFL in one world. Recruit him, coach him, draft him, then coach him again.</span></button>
        <button class="fe-card" data-m="college"><i>🏈</i><b>COLLEGE DYNASTY</b><span>Take over any FBS program.</span></button>
        <button class="fe-card" data-m="nfl"><i>🏟</i><b>NFL FRANCHISE</b><span>Coach, GM, or both.</span></button>
        <button class="fe-card" data-m="load"><i>☰</i><b>LOAD FRANCHISE</b><span>Continue a saved universe.</span></button>
      </div><div class="row"><button class="btn ghost" data-m="back">← Back</button></div></div></div>`);
    UI.app().onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; const m = b.dataset.m; if (m === 'back') return CAREER.title(); if (m === 'load') return this.loadScreen(); this.gate(m); };
  },
  // v36: a new franchise only goes into a franchise slot verified empty; when all five are used, the player decides
  async gate(mode) {
    UI.render('<div class="page"><div class="loading-big">CHECKING SAVE SLOTS…</div></div>');
    const a = await FRSAVE.allocate();
    if (a.error) { UI.toast('Your account can\'t be reached — new franchises are paused until it is (nothing was changed)'); return this.entry(); }
    if (a.full) return SAVEUI.full('franchise', { onFreed: () => this.gate(mode), onCancel: () => this.entry(), why: 'before starting another franchise' });
    this.setup(mode, a.slot, a.list);
  },
  setup(mode, slot, list) {
    UI.render(`<div class="page"><div class="loading-big">GENERATING UNIVERSE…<small>Colleges, NFL rosters, coaches, recruiting class</small></div></div>`);
    setTimeout(() => {
      FR.newUniverse({ mode }); const U_ = FR.U;
      for (const t of Object.values(U_.teams)) { const u = FR.unitR(t); t._pre = u; const wp = U.clamp(0.5 + (u.ovr - (t.id[0] === 'N' ? 76 : 70)) * 0.035 + FR.gauss() * 0.12, 0.08, 0.95), g = t.id[0] === 'N' ? 17 : 12, w = Math.round(wp * g); t.hist.push({ y: U_.year - 1, w, l: g - w, t: 0, rk: null }); }
      if (typeof REAL_POLL !== 'undefined' && U_.year - 1 === REAL_POLL.y) for (const [rk, ab, rec] of REAL_POLL.poll) { const t = U_.teams['C' + ab]; if (!t) continue; const [w, l] = rec.split('-').map(Number), h = t.hist[t.hist.length - 1]; Object.assign(h, { w, l, rk, real: 1 }); }
      this._st = { mode, lv: mode === 'nfl' ? 'N' : 'C', filter: 'all', team: null, step: 0, coach: { fn: '', ln: '', exp: 'Veteran', arch: 'Tactician', off: 'Spread', def: '4-3', age: 42 }, role: 'HCGM', settings: { diff: 'All-American', qlen: 300, injuries: 1, recruit: 'manual', trades: 'normal', deadline: 9, cutscenes: 'normal' }, slot: slot, used: Object.fromEntries((list || []).filter((e) => e.occ).map((e) => [e.slot, 1])), name: '' };
      this.setupDraw();
    }, 30);
  },
  setupDraw() {
    const st = this._st, U_ = FR.U;
    if (st.step === 0) {
      const lv = st.lv, T = Object.values(U_.teams).filter((t) => t.id[0] === lv && (st.filter === 'all' || t.conf === st.filter || (lv === 'N' && t.conf + ' ' + t.div === st.filter)));
      const groups = lv === 'C' ? ['all', 'SEC', 'B1G', 'B12', 'ACC', 'IND', 'G5', 'FCS'] : ['all', 'AFC', 'NFC'];
      T.sort((a, b) => b._pre.ovr - a._pre.ovr);
      UI.render(`<div class="page wide"><div class="page-head"><div><div class="kicker">${st.mode === 'cu' ? 'CONNECTED UNIVERSE' : st.mode === 'nfl' ? 'NFL FRANCHISE' : 'COLLEGE DYNASTY'} · SELECT YOUR TEAM</div><h2>CHOOSE A ${lv === 'N' ? 'FRANCHISE' : 'PROGRAM'}</h2></div><div class="row">${st.mode === 'cu' ? `<div class="seg"><button class="${lv === 'C' ? 'on' : ''}" data-lv="C">COLLEGE</button><button class="${lv === 'N' ? 'on' : ''}" data-lv="N">NFL</button></div>` : ''}<button class="btn ghost" data-back="1">Back</button></div></div>
        <div class="seg sm">${groups.map((g) => `<button class="${st.filter === g ? 'on' : ''}" data-f="${g}">${g === 'all' ? 'ALL' : CONF_NAMES[g] || g}</button>`).join('')}</div>
        <div class="team-grid">${T.map((t) => { const h = t.hist[t.hist.length - 1], u = t._pre, exp = t.id[0] === 'C' ? ['', 'Rebuild', 'Bowl hopeful', 'Bowl team', 'Contender', 'Playoff team', 'Title or bust'][t.pr] : (t.owner || {}).goal; return `<button class="tcard" data-t="${t.id}" style="--c1:${t.c1};--c2:${t.c2}">${this.crest(t, 64)}<div class="tc-n"><b>${U.esc(t.name)}</b><span>${t.id[0] === 'C' ? (CONF_NAMES[t.conf] || t.conf) + ' · ' + this.stars(t.pr > 5 ? 5 : t.pr) : t.conf + ' ' + t.div}</span></div>
          <div class="tc-r"><div><small>OVR</small>${this.ovr(u.ovr)}</div><div><small>OFF</small><b>${Math.round(u.off)}</b></div><div><small>DEF</small><b>${Math.round(u.def)}</b></div></div>
          <div class="tc-f"><span>${h.y}: ${h.w}-${h.l}${h.rk ? ' · AP #' + h.rk : ''}</span><span>${U.esc(BRANDING.stadium(t.abbr, t.id[0] === 'N' ? 'nfl' : 'college'))}</span>${t.real ? '<span class="real">REAL ROSTER</span>' : ''}${(typeof REAL_POLL !== 'undefined' ? REAL_POLL.heisman : []).filter((x) => x[0] === t.abbr && t.id[0] === 'C').map((x) => `<span class="real">${x[0] === 'OSU' && 0 ? '' : '2026 Heisman finalist: '}${U.esc(x[1].split(', ').reverse().join(' '))}</span>`).join('')}<span>${U.esc(exp || '')}</span>${t.id[0] === 'N' ? `<span>Cap space ${FRCAP.fmt(FRCAP.space(t))}</span>` : `<span>NIL $${t.nil}M</span>`}</div></button>`; }).join('')}</div></div>`);
      UI.app().onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.back) return this.entry(); if (b.dataset.lv) { st.lv = b.dataset.lv; st.filter = 'all'; return this.setupDraw(); } if (b.dataset.f) { st.filter = b.dataset.f; return this.setupDraw(); } if (b.dataset.t) { st.team = b.dataset.t; st.step = 1; this.setupDraw(); } };
      return;
    }
    const t = FR.T(st.team), nfl = t.id[0] === 'N', c = st.coach;
    if (st.step === 1) {
      const opt = (k, L, cur) => `<div class="seg wrap">${L.map((x) => `<button class="${cur === x ? 'on' : ''}" data-${k}="${x}">${x}</button>`).join('')}</div>`;
      UI.render(`<div class="page"><div class="page-head"><div><div class="kicker">${U.esc(t.name)} · COACH IDENTITY</div><h2>WHO'S THE HEAD COACH?</h2></div><button class="btn ghost" data-back="1">Back</button></div>
        <div class="grid2"><div class="card"><div class="coach-prev">${APPEAR.portrait(APPEAR.hash((c.fn || 'X') + (c.ln || 'Y') + 'coach'), { c1: '#1c1f26', c2: t.c1, size: 160 })}</div>
          <label>First name<input id="cfn" value="${U.esc(c.fn)}" maxlength="16"></label><label>Last name<input id="cln" value="${U.esc(c.ln)}" maxlength="18"></label><label>Age<input id="cage" type="number" min="28" max="72" value="${c.age}"></label></div>
        <div class="card"><h4>COACHING EXPERIENCE</h4>${opt('exp', ['Rookie', 'Coordinator', 'Veteran', 'Legend'], c.exp)}<h4>ARCHETYPE</h4>${opt('arch', ['Recruiter', 'Developer', 'Tactician', 'Motivator'], c.arch)}
          <h4>OFFENSIVE PHILOSOPHY</h4>${opt('off', FRD.OFF_SCHEMES, c.off)}<h4>DEFENSIVE PHILOSOPHY</h4>${opt('def', FRD.DEF_SCHEMES, c.def)}
          ${nfl ? `<h4>RESPONSIBILITIES</h4>${opt('role', ['HC', 'GM', 'HCGM'], st.role)}<p class="hint">HC: coach games, GM handles the roster (and may disagree with you). GM: run the front office, games are coached for you. HCGM: both.</p>` : ''}</div></div>
        <div class="row end"><button class="btn big gold" data-next="1">NEXT: SETTINGS ›</button></div></div>`);
      const grab = () => { c.fn = this.$('cfn').value.trim() || 'Coach'; c.ln = this.$('cln').value.trim() || 'Smith'; c.age = +this.$('cage').value || 42; };
      UI.app().onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.back) { st.step = 0; return this.setupDraw(); } grab(); for (const k of ['exp', 'arch', 'off', 'def']) if (b.dataset[k]) { c[k] = b.dataset[k]; return this.setupDraw(); } if (b.dataset.role) { st.role = b.dataset.role; return this.setupDraw(); } if (b.dataset.next) { st.step = 2; this.setupDraw(); } };
      return;
    }
    if (st.step === 2) {
      const S = st.settings, opt = (k, L, lab) => `<div class="set-row"><span>${lab}</span><div class="seg">${L.map(([v, n]) => `<button class="${String(S[k]) === String(v) ? 'on' : ''}" data-k="${k}" data-v="${v}">${n}</button>`).join('')}</div></div>`;
      UI.render(`<div class="page"><div class="page-head"><div><div class="kicker">${U.esc(t.name)} · FRANCHISE SETTINGS</div><h2>SETTINGS</h2></div><button class="btn ghost" data-back="1">Back</button></div>
        <div class="card">${opt('diff', [['Freshman', 'Freshman'], ['Varsity', 'Varsity'], ['All-American', 'All-American'], ['Heisman', 'Heisman']], 'Difficulty')}${opt('qlen', [[180, '3 min'], [300, '5 min'], [480, '8 min'], [720, '12 min']], 'Quarter length (played games)')}
          ${opt('injuries', [[0, 'Off'], [0.6, 'Low'], [1, 'Normal'], [1.4, 'High']], 'Injury frequency')}${opt('recruit', [['manual', 'Manual'], ['auto', 'Automatic']], 'Recruiting')}${opt('trades', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], 'Trade difficulty')}
          ${opt('deadline', [[6, 'Week 6'], [9, 'Week 9'], [12, 'Week 12']], 'NFL trade deadline')}${opt('cutscenes', [['major', 'Major only'], ['normal', 'Normal'], ['all', 'All']], 'Cutscene frequency')}
          <div class="set-row"><span>Franchise name</span><input id="fname" value="${U.esc(st.name || t.name + ' ' + (st.mode === 'cu' ? 'Universe' : st.mode === 'nfl' ? 'Franchise' : 'Dynasty'))}" maxlength="40"></div>
          <div class="set-row"><span>Save slot</span><div class="seg">${FRSAVE.FSLOTS.map((s) => `<button class="${st.slot === s ? 'on' : ''}" data-slot="${s}" ${st.used[s] ? 'disabled title="In use — free it from Load Franchise"' : ''}>${s.slice(1)}${st.used[s] ? ' · in use' : ''}</button>`).join('')}</div></div>
          <p class="hint">Ratings in this mode are generated estimates. NFL first-string names follow the Ourlads depth charts (Dec 2026); salary cap figures follow the 2026 cap. Nothing here is an official EA rating.</p></div>
        <div class="row end"><button class="btn big gold" data-go="1">START ${st.mode === 'cu' ? 'UNIVERSE' : st.mode === 'nfl' ? 'FRANCHISE' : 'DYNASTY'} ›</button></div></div>`);
      UI.app().onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; st.name = this.$('fname').value; if (b.dataset.back) { st.step = 1; return this.setupDraw(); } if (b.dataset.k) { S[b.dataset.k] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; return this.setupDraw(); } if (b.dataset.slot) { if (!st.used[b.dataset.slot]) st.slot = b.dataset.slot; return this.setupDraw(); }
        if (b.dataset.go) { for (const T of Object.values(FR.U.teams)) delete T._pre; FRFLOW.attach({ mode: st.mode, team: st.team, coach: c, role: nfl ? st.role : 'HC', settings: S, name: st.name }); b.disabled = true; const r = await FRSAVE.createIn(FR.U, st.slot); if (!r.ok) { b.disabled = false; return UI.toast(r.why === 'occupied' ? 'Franchise slot ' + st.slot.slice(1) + ' was just used elsewhere — nothing was overwritten. Pick another slot.' : 'Your account can\'t be reached — the franchise was not created. Try again.'); } this.intro(); } };
    }
  },
  async intro() {
    const t = FR.userTeam(), me = FR.Co(FR.U.user.coach), b = FRPEOPLE.boss();
    await FRSCENE.show({ bg: t.id[0] === 'N' ? 'podium' : 'press', title: 'INTRODUCTORY PRESS CONFERENCE', left: { seed: me.ap, c1: '#1c1f26', c2: t.c1, name: me.fn + ' ' + me.ln, sub: 'Head Coach', w: 210, smile: true }, right: { seed: APPEAR.hash(b.n || 'boss'), c1: '#262a33', c2: '#ddd', name: b.n, sub: t.id[0] === 'N' ? 'Owner' : 'Athletic Director', w: 200 },
      lines: [`${b.n}: "Please welcome the new head coach of the ${t.name}, ${me.fn} ${me.ln}."`, `The expectation: ${b.goal || 'win'}.`], choices: [{ t: '"We will compete for championships here."' }, { t: '"We\'re going to build this the right way."' }] }, { team: t });
    this.hub('home');
  },
  // ------------------------------------------------------------------ hub shell
  TABS: { C: [['home', 'HOME'], ['team', 'TEAM'], ['recruit', 'RECRUITING'], ['portal', 'TRANSFER PORTAL'], ['staff', 'COACHING'], ['sched', 'SCHEDULE'], ['stats', 'STATS'], ['rank', 'RANKINGS'], ['league', 'LEAGUE'], ['career', 'COACH CAREER'], ['set', 'SETTINGS']],
    N: [['home', 'HOME'], ['team', 'TEAM'], ['roster', 'ROSTER'], ['fa', 'FREE AGENCY'], ['trade', 'TRADES'], ['draft', 'DRAFT'], ['staff', 'STAFF'], ['sched', 'SCHEDULE'], ['stats', 'STATS'], ['league', 'LEAGUE'], ['career', 'COACH CAREER'], ['set', 'SETTINGS']] },
  hub(tab) {
    if (tab) this.tab = tab; const U_ = FR.U, t = FR.userTeam(), nfl = t.id[0] === 'N', me = FR.Co(U_.user.coach);
    document.documentElement.style.setProperty('--tc1', t.c1); document.documentElement.style.setProperty('--tc2', t.c2);
    const rec = `${t.rec.w}-${t.rec.l}${t.rec.t ? '-' + t.rec.t : ''}`, stand = nfl ? `${U.ordN(FRL.divStandings(t.conf, t.div).indexOf(t) + 1)} ${t.conf} ${t.div}` : `${t.rank <= 25 ? '#' + t.rank + ' · ' : ''}${CONF_NAMES[t.conf] || t.conf} ${t.rec.cw}-${t.rec.cl}`;
    const inbox = FRPEOPLE.pending().length;
    const body = (this['t_' + this.tab] || this.t_home).call(this);
    UI.render(`<div class="fr" style="--c1:${t.c1};--c2:${t.c2}">
      <header class="fr-top"><div class="ft-team">${this.crest(t, 58)}<div><b>${U.esc(t.name)}</b><span>${rec} · ${stand}</span></div></div>
        <div class="ft-mid"><span class="ft-phase">${U_.year} · ${U_.phase === 'season' ? 'WEEK ' + U_.week : (FRFLOW.LABEL[U_.phase] || U_.phase).toUpperCase()}</span><span>${U.esc(me.fn + ' ' + me.ln)} · ${U_.user.role === 'HCGM' ? 'HC/GM' : U_.user.role === 'GM' ? 'GM' : 'Head Coach'}</span></div>
        <div class="ft-right">${nfl ? `<div><small>CAP SPACE</small><b>${FRCAP.fmt(FRCAP.space(t, U_.phase === 'season' || U_.phase === 'preseason' ? U_.year : U_.year + 1))}</b></div>` : `<div><small>NIL BUDGET</small><b>$${(t.nil - FRREC.nilCommitted(t)).toFixed(1)}M</b></div><div><small>REC. PTS</small><b>${U_.user.rp || 0}</b></div>`}<div><small>CHEMISTRY</small><b>${t.chem}</b></div>${inbox ? `<button class="ft-inbox" data-inbox="1">✉ ${inbox}</button>` : ''}<button class="btn gold" data-adv="1">${this.advLabel()}</button></div></header>
      <nav class="fr-tabs">${this.TABS[nfl ? 'N' : 'C'].map(([k, n]) => `<button class="${this.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</nav>
      <main class="fr-main">${body}</main></div>`);
    UI.app().onclick = (e) => this.click(e); if (this.after) { const f = this.after; this.after = null; f(); }
  },
  advLabel() { const U_ = FR.U; if (U_.phase === 'season') { const g = FRL.userGame(); return g ? 'PLAY WEEK ' + U_.week + ' ›' : 'ADVANCE ›'; } const nx = FRFLOW.OFF[FRFLOW.OFF.indexOf(U_.phase) + 1]; return U_.phase === 'preseason' ? 'START SEASON ›' : 'NEXT: ' + (FRFLOW.LABEL[nx] || nx || 'SEASON').toUpperCase() + ' ›'; },
  async click(e) {
    const b = e.target.closest('[data-tab],[data-adv],[data-inbox],[data-ev],[data-p],[data-t],[data-g],[data-act],[data-sort],[data-f],[data-x]'); if (!b) return;
    const d = b.dataset;
    if (d.tab) { this.sub = null; return this.hub(d.tab); }
    if (d.inbox) return this.inbox();
    if (d.ev) { const ev = FR.U.inbox.find((x) => x.id === d.ev); if (ev) { await FRSCENE.event(ev); this.hub(); } return; }
    if (d.adv) return this.advance();
    if (d.p) return this.playerCard(d.p);
    if (d.t) return this.teamPage(d.t);
    if (d.g) return this.boxScore(FR.U.games.find((g) => g.id === d.g));
    if (d.sort) { this.sortK = this.sortK === d.sort ? '-' + d.sort : d.sort; return this.hub(); }
    if (d.f) { this.filt = Object.assign(this.filt || {}, JSON.parse(d.f)); return this.hub(); }
    if (d.act || d.x) return this.action(d, b);
  },
  async inbox() { for (const ev of FRPEOPLE.pending().slice(0, 6)) await FRSCENE.event(ev); this.hub(); },
  async advance() {
    const U_ = FR.U;
    // events that need you first (cutscene frequency setting)
    const pend = FRPEOPLE.pending(); const must = pend.filter((e) => ['commit', 'title', 'press', 'declare', 'portalEnter', 'bench', 'boss'].includes(e.k) || U_.settings.cutscenes === 'all');
    if (U_.settings.cutscenes !== 'major' && must.length) { for (const ev of must.slice(0, 3)) await FRSCENE.event(ev); }
    if (U_.phase === 'season') {
      const g = FRL.userGame(); if (g) return this.gameDay(g);
      const r = FRL.advance(); FRSAVE.autosave(); if (r === 'season-over') return this.awardsShow(); return this.hub('home');
    }
    if (U_.phase === 'draft' && U_.draft && U_.draft.i < U_.draft.order.length && FR.isNFL() && U_.user.role !== 'HC') { UI.toast('Finish the draft first (or sim to the end in the Draft tab)'); return this.hub('draft'); }
    if (U_.phase === 'carousel' && U_.offers && U_.offers.some((o) => o.stage === 'offer')) { if (!confirm('You have a job offer waiting. Advance and let it expire?')) return this.hub('career'); }
    UI.render(`<div class="page"><div class="loading-big">${(FRFLOW.LABEL[FRFLOW.OFF[FRFLOW.OFF.indexOf(U_.phase) + 1]] || 'NEW SEASON').toUpperCase()}…</div></div>`);
    setTimeout(async () => { const ph = FRFLOW.next(); FRSAVE.autosave(); if (ph === 'draft' && FR.isNFL()) { this.tab = 'draft'; } if (ph === 'signing' && !FR.isNFL()) await this.signingShow(); this.hub(ph === 'combine' && FR.isNFL() ? 'draft' : ph === 'portal' && !FR.isNFL() ? 'portal' : ph === 'fa' && FR.isNFL() ? 'fa' : 'home'); }, 40);
  },
  // ------------------------------------------------------------------ HOME
  t_home() {
    const U_ = FR.U, t = FR.userTeam(), nfl = t.id[0] === 'N', g = U_.phase === 'season' ? FRL.userGame() || FRL.gamesOf(t.id).find((x) => !x.done) : null;
    let main = '';
    if (g) {
      const o = FR.T(g.h === t.id ? g.a : g.h), home = g.h === t.id, uo = FR.unitR(o), ut = FR.unitR(t);
      const recS = (x) => `${x.rec.w}-${x.rec.l}`, rk = (x) => x.id[0] === 'C' && x.rank <= 25 ? `<i>#${x.rank}</i>` : '';
      main = `<div class="card matchup" style="--oc:${o.c1}"><div class="kicker">${g.name ? U.esc(g.name) : 'WEEK ' + g.w} · ${g.neutral ? 'NEUTRAL SITE' : U.esc(BRANDING.stadium(FR.T(g.h).abbr, FR.T(g.h).id[0] === 'N' ? 'nfl' : 'college')).toUpperCase()}${g.rival ? ' · RIVALRY' : ''}</div>
        <div class="mu"><div class="mu-t">${this.crest(t, 92)}<b>${rk(t)}${U.esc(t.name)}</b><span>${recS(t)} · OVR ${ut.ovr}</span></div><div class="mu-vs">${g.w === U_.week ? 'VS' : 'WK ' + g.w}</div><div class="mu-t">${this.crest(o, 92)}<b>${rk(o)}${U.esc(o.name)}</b><span>${recS(o)} · OVR ${uo.ovr}</span></div></div>
        <div class="scout"><div><small>THEIR QB</small>${(() => { const q = FR.depth(o).QB[0]; return q ? `<b>${U.esc(FR.name(q))}</b> ${this.ovr(q.ovr)}` : '—'; })()}</div><div><small>OFFENSE</small><b>${Math.round(uo.off)}</b></div><div><small>DEFENSE</small><b>${Math.round(uo.def)}</b></div><div><small>SCHEME</small><b>${U.esc(o.scheme.join(' · '))}</b></div></div>
        ${g.w === U_.week ? `<div class="row">${U_.user.role !== 'GM' ? `<button class="btn big gold" data-act="play" data-m="full">PLAY GAME</button><button class="btn" data-act="play" data-m="offense">OFFENSE ONLY</button><button class="btn" data-act="play" data-m="defense">DEFENSE ONLY</button><button class="btn" data-act="play" data-m="moments">KEY MOMENTS</button>` : ''}<button class="btn ghost" data-act="sim">SIM GAME</button></div>` : ''}</div>`;
    } else main = this.phasePanel();
    const pend = FRPEOPLE.pending().slice(0, 5);
    const news = U_.news.filter((n) => n.t === t.id || n.k === 'big').slice(0, 7);
    const lead = this.teamLeaders(t), inj = FR.roster(t.id).filter((p) => p.inj && p.inj.w > 0).sort((a, b) => b.ovr - a.ovr).slice(0, 6);
    return `<div class="home-grid"><div class="hg-main">${main}
      ${pend.length ? `<div class="card"><h4>NEEDS YOUR ATTENTION</h4><div class="ev-list">${pend.map((e) => { const p = e.pid ? FR.P(e.pid) : null; return `<button class="ev" data-ev="${e.id}">${p ? this.face(p, 34) : '<span class="ev-i">✉</span>'}<div><b>${this.evTitle(e)}</b><span>${p ? U.esc(FR.name(p)) + ' · ' + p.pos : ''}</span></div><i>›</i></button>`; }).join('')}</div></div>` : ''}
      <div class="card"><h4>TEAM NEWS</h4><div class="news-list">${news.map((n) => `<div class="nw"><b>${U.esc(n.h)}</b><span>${U.esc(n.b)}</span></div>`).join('') || '<p class="dim">Nothing yet.</p>'}</div></div></div>
      <div class="hg-side"><div class="card"><h4>TEAM LEADERS</h4>${lead}</div>
      <div class="card"><h4>${nfl ? 'DIVISION' : 'CONFERENCE'}</h4>${this.miniStand(t)}</div>
      <div class="card"><h4>INJURY REPORT</h4>${inj.length ? inj.map((p) => `<div class="li" data-p="${p.id}"><span>${p.pos}</span><b>${U.esc(FR.short(p))}</b><em>${U.esc(p.inj.t)} · ${p.inj.w} wk</em></div>`).join('') : '<p class="dim">Healthy.</p>'}</div>
      ${nfl ? (() => { const y = U_.year, sp = FRCAP.space(t, y), picks = t.picks.filter((k) => k.y === y + 1), mor = FR.roster(t.id).reduce((a, p) => a + (p.mor || 60), 0) / Math.max(1, FR.roster(t.id).length), inj = FR.roster(t.id).filter((p) => p.inj).length; return `<div class="card"><h4>FRONT OFFICE</h4>
        <div class="fo-grid"><div><small>CAP SPACE ${y}</small><b class="${sp < 0 ? 'dn' : ''}">$${sp.toFixed(1)}M</b></div><div><small>${y + 1} PICKS</small><b>${picks.length}</b><em>${picks.map((k) => 'R' + k.r + (k.from !== t.abbr ? ' (' + k.from + ')' : '')).join(' ')}</em></div><div><small>ROSTER</small><b>${FR.roster(t.id).length}/53</b></div><div><small>TEAM MORALE</small><b>${Math.round(mor)}</b></div><div><small>INJURED</small><b>${inj}</b></div><div><small>CHEMISTRY</small><b>${Math.round(t.chem || 50)}</b></div></div></div>`; })() : ''}
      <div class="card"><h4>${nfl ? 'OWNER' : 'ATHLETIC DIRECTOR'}</h4>${(() => { const b = FRPEOPLE.boss(); return `<div class="li"><b>${U.esc(b.n)}</b><em>${U.esc(b.goal || '')}</em></div>${this.meter('Relationship', b.rel)}${this.meter('Fan approval', t.fan || 60)}${this.meter('Media reputation', U_.media.rep)}`; })()}</div></div></div>`;
  },
  meter(l, v) { return `<div class="meter"><span>${l}</span><div><i style="width:${U.clamp(v, 0, 100)}%;background:${v >= 66 ? '#3ddc84' : v >= 40 ? '#ffd23f' : '#ff4d6d'}"></i></div><b>${Math.round(v)}</b></div>`; },
  evTitle(e) { return { ptime: 'Playing-time meeting', bench: 'Benched player wants to talk', promo: 'New starter', pos: 'Position change request', dev: 'Development talk', disc: 'Discipline issue', transfer: 'Transfer thoughts', ext: 'Extension request', staff: 'Complaint about staff', gm: 'GM meeting', boss: 'Meeting with your boss', declare: 'NFL Draft decision', portalEnter: 'Player entered the portal', press: 'Press conference', commit: 'Commitment ceremony', decommit: 'Decommitment', signed: 'Major signing', title: 'Championship celebration', elim: 'Season-ending loss', fired: 'You were fired' }[e.k] || e.k; },
  teamLeaders(t) {
    const R = FR.roster(t.id), top = (k, lab) => { const p = R.filter((x) => x.st[k]).sort((a, b) => b.st[k] - a.st[k])[0]; return p ? `<div class="li" data-p="${p.id}"><span>${lab}</span><b>${U.esc(FR.short(p))}</b><em>${(p.st[k] || 0).toLocaleString()}</em></div>` : ''; };
    return top('pyd', 'PASS') + top('ryd', 'RUSH') + top('recyd', 'REC') + top('tkl', 'TKL') + top('sck', 'SACK') + top('dint', 'INT') || '<p class="dim">Season hasn\'t started.</p>';
  },
  miniStand(t) {
    const L = t.id[0] === 'N' ? FRL.divStandings(t.conf, t.div) : FRL.confStandings(t.conf).slice(0, 8);
    return `<table class="tbl sm"><tbody>${L.map((x) => `<tr class="${x.id === t.id ? 'me' : ''}" data-t="${x.id}"><td>${x.id[0] === 'C' && x.rank <= 25 ? '<i>' + x.rank + '</i> ' : ''}${U.esc(x.abbr)}</td><td>${x.rec.w}-${x.rec.l}</td><td>${x.id[0] === 'C' ? x.rec.cw + '-' + x.rec.cl : (x.rec.dw || 0) + '-' + (x.rec.dl || 0)}</td></tr>`).join('')}</tbody></table>`;
  },
  // ------------------------------------------------------------------ game day
  async gameDay(g) { return this.action({ act: 'play', m: 'choose' }); },
  async action(d, b) {
    const U_ = FR.U, t = FR.userTeam();
    if (d.act === 'play') {
      const g = FRL.userGame(); if (!g) return;
      if (d.m === 'choose') return this.hub('home');
      for (const ev of FRPEOPLE.pending().filter((e) => e.k === 'bench' || e.k === 'disc').slice(0, 2)) await FRSCENE.event(ev);
      await this.pregame(g); FRPLAY.start(g, d.m); return;
    }
    if (d.act === 'sim') { const g = FRL.userGame(); if (!g) return; FRL.simGame(g); FRSAVE.autosave(); return this.boxScore(g, true); }
    if (d.x && FRUI2['x_' + d.x]) return FRUI2['x_' + d.x](d, b);
    if (FRUI2[d.act]) return FRUI2[d.act](d, b);
  },
  async pregame(g) {
    const H = FR.T(g.h), A = FR.T(g.a), t = FR.userTeam();
    const qbs = [FR.depth(A).QB[0], FR.depth(H).QB[0]];
    await FRSCENE.show({ bg: 'field', title: (g.name || 'WEEK ' + g.w).toUpperCase() + (g.rival ? ' · RIVALRY' : ''), left: qbs[0] && { seed: qbs[0].ap, num: qbs[0].num, w: qbs[0].wt, helmet: true, c1: A.c1, c2: A.c2, name: FR.name(qbs[0]), sub: A.name + ' · QB' }, right: qbs[1] && { seed: qbs[1].ap, num: qbs[1].num, w: qbs[1].wt, helmet: true, c1: H.c1, c2: H.c2, name: FR.name(qbs[1]), sub: H.name + ' · QB' },
      lines: [`${A.id[0] === 'C' && A.rank <= 25 ? '#' + A.rank + ' ' : ''}${A.name} (${A.rec.w}-${A.rec.l}) at ${H.id[0] === 'C' && H.rank <= 25 ? '#' + H.rank + ' ' : ''}${H.name} (${H.rec.w}-${H.rec.l})`, g.neutral ? 'Neutral site.' : `${BRANDING.stadium(H.abbr, H.id[0] === 'N' ? 'nfl' : 'college')}${H.real && H.real.cap ? ' — ' + H.real.cap.toLocaleString() + ' strong.' : '.'}`], choices: [{ t: 'Kick off' }] }, { team: t });
  },
  boxScore(g, fresh) {
    const H = FR.T(g.h), A = FR.T(g.a), t = FR.userTeam(); if (!g.done) return;
    const tsRow = (k, lab, f) => `<tr><td>${f ? f(g.box.a) : g.box.a[k] || 0}</td><th>${lab}</th><td>${f ? f(g.box.h) : g.box.h[k] || 0}</td></tr>`;
    const pb = g.pbox || {}, rows = (side) => Object.entries(pb).map(([id, b]) => [FR.P(id), b]).filter(([p]) => p && (p.team === side || true) && (side === 'any' || p.team === side));
    const grp = (tid) => { const L = Object.entries(pb).map(([id, b]) => [FR.P(id), b]).filter(([p]) => p && p.team === tid); const pass = L.filter(([, b]) => b.att), rush = L.filter(([, b]) => b.car), rec = L.filter(([, b]) => b.rec || b.tgt), def = L.filter(([, b]) => b.tkl || b.sck || b.dint).sort((a, b) => (b[1].tkl || 0) - (a[1].tkl || 0)).slice(0, 6);
      const r = (p, s) => `<tr data-p="${p.id}"><td>${U.esc(FR.short(p))}</td><td>${s}</td></tr>`;
      return `${pass.map(([p, b]) => r(p, `${b.cmp || 0}/${b.att} · ${b.pyd || 0} yds · ${b.ptd || 0} TD · ${b.int || 0} INT`)).join('')}${rush.map(([p, b]) => r(p, `${b.car} car · ${b.ryd || 0} yds${b.rtd ? ' · ' + b.rtd + ' TD' : ''}`)).join('')}${rec.map(([p, b]) => r(p, `${b.rec || 0} rec · ${b.recyd || 0} yds${b.rectd ? ' · ' + b.rectd + ' TD' : ''}`)).join('')}${def.map(([p, b]) => r(p, `${b.tkl || 0} tkl${b.sck ? ' · ' + b.sck + ' sck' : ''}${b.dint ? ' · ' + b.dint + ' INT' : ''}`)).join('')}`; };
    const pog = FR.P(g.pog), win = (g.hs > g.as ? H : A);
    UI.render(`<div class="page wide box"><div class="page-head"><div><div class="kicker">${g.name ? U.esc(g.name) : FR.U.year + ' · WEEK ' + g.w}${g.played ? ' · PLAYED (' + g.played + ')' : ''}</div><h2>FINAL${g.ot ? ' / OT' : ''}</h2></div><button class="btn gold" data-back="1">${fresh ? 'CONTINUE ›' : 'Back'}</button></div>
      <div class="final"><div class="fs" style="--c:${A.c1}">${this.crest(A, 80)}<b>${U.esc(A.name)}</b><em>${g.as}</em></div><div class="fs" style="--c:${H.c1}"><em>${g.hs}</em><b>${U.esc(H.name)}</b>${this.crest(H, 80)}</div></div>
      ${pog ? `<div class="card pog">${this.face(pog, 70)}<div><small>PLAYER OF THE GAME</small><b>${U.esc(FR.name(pog))}</b><span>${pog.pos} · ${U.esc(FR.T(pog.team).name)}${pb[pog.id] ? ' · ' + FR.statLine(pog.pos, pb[pog.id]) : ''}</span></div></div>` : ''}
      <div class="grid3"><div class="card"><h4>TEAM STATS</h4><table class="tbl ts"><thead><tr><th>${A.abbr}</th><th></th><th>${H.abbr}</th></tr></thead><tbody>${tsRow('yds', 'Total yards')}${tsRow('pyds', 'Passing')}${tsRow('ryds', 'Rushing')}${tsRow('fd', 'First downs')}${tsRow('', '3rd down', (b) => (b.c3 || 0) + '/' + (b.a3 || 0))}${tsRow('to', 'Turnovers')}${tsRow('sacks', 'Sacks')}${tsRow('', 'Penalties', (b) => (b.pen || 0) + '-' + (b.peny || 0))}${tsRow('', 'Possession', (b) => U.clock(Math.round((b.top || 0) / (900 * 4) * 3600)))}</tbody></table></div>
      <div class="card"><h4>${U.esc(A.abbr)}</h4><table class="tbl">${grp(A.id)}</table></div><div class="card"><h4>${U.esc(H.abbr)}</h4><table class="tbl">${grp(H.id)}</table></div></div>
      ${g.log ? `<div class="card"><h4>PLAY-BY-PLAY (LAST DRIVES)</h4><div class="pbp">${g.log.map((l) => `<div class="${l.big ? 'big' : ''}"><i>${l.c}</i><span>${U.esc(l.t)}</span><em>${l.s}</em></div>`).join('')}</div></div>` : ''}</div>`);
    UI.app().onclick = async (e) => { const x = e.target.closest('[data-p],[data-back]'); if (!x) return; if (x.dataset.p) return this.playerCard(x.dataset.p); if (fresh) { const r = FRL.advance(); FRSAVE.autosave(); for (const ev of FRPEOPLE.pending().filter((e) => e.k === 'press' || e.k === 'title').slice(0, 2)) await FRSCENE.event(ev); if (r === 'season-over') return this.awardsShow(); } this.hub('home'); };
  },
  // ------------------------------------------------------------------ TEAM (roster & depth)
  t_team() {
    const t = FR.userTeam(), nfl = t.id[0] === 'N', sub = this.sub || 'roster';
    const subs = `<div class="seg">${[['roster', 'ROSTER'], ['depth', 'DEPTH CHART'], ['capt', 'CAPTAINS'], ['dev', 'DEVELOPMENT']].map(([k, n]) => `<button class="${sub === k ? 'on' : ''}" data-x="sub" data-v="${k}">${n}</button>`).join('')}</div>`;
    if (sub === 'depth') return subs + this.depthView(t);
    if (sub === 'capt') return subs + this.captView(t);
    if (sub === 'dev') return subs + this.devView(t);
    const filt = (this.filt && this.filt.pos) || 'ALL'; let R = FR.roster(t.id).filter((p) => filt === 'ALL' || p.pos === filt);
    const k = (this.sortK || '-ovr').replace('-', ''), dir = (this.sortK || '-ovr')[0] === '-' ? -1 : 1, val = (p) => k === 'name' ? p.ln : k === 'pos' ? FRD.POS.indexOf(p.pos) : (k === 'mor' ? p.mor : k === 'tr' ? p.tr : k === 'age' ? p.age : k === 'pot' ? p.pot : p.ovr);
    R.sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * dir);
    const D = FR.depth(t), role = (p) => { const i = (D[p.pos] || []).indexOf(p); return i < (FRD.STARTERS[p.pos] || 1) ? '<em class="st">STARTER</em>' : i < (FRD.STARTERS[p.pos] || 1) * 2 ? '<em>2ND</em>' : '<em class="dim">RESERVE</em>'; };
    return subs + `<div class="seg sm">${['ALL'].concat(FRD.POS).map((p) => `<button class="${filt === p ? 'on' : ''}" data-f='{"pos":"${p}"}'>${p}</button>`).join('')}</div>
      <table class="tbl roster"><thead><tr><th></th><th data-sort="pos">POS</th><th>#</th><th data-sort="name">NAME</th><th data-sort="age">${nfl ? 'AGE' : 'CLASS'}</th><th data-sort="ovr">OVR</th><th data-sort="pot">POT</th><th>DEV</th><th>ROLE</th><th data-sort="mor">MORALE</th><th data-sort="tr">TRUST</th><th>STATUS</th><th>${nfl ? 'CAP HIT' : 'NIL'}</th></tr></thead>
      <tbody>${R.map((p) => `<tr data-p="${p.id}"><td>${this.face(p, 30)}</td><td>${p.pos}</td><td>${p.num}</td><td><b>${U.esc(FR.name(p))}</b>${(t.capts || []).includes(p.id) ? ' <i class="cap">C</i>' : ''}</td><td>${this.cls(p)}</td><td>${this.ovr(p.ovr)}</td><td>${this.potL(p)}</td><td>${this.dev(p)}</td><td>${role(p)}</td><td>${this.bar(p.mor)}</td><td>${this.bar(p.tr)}</td><td>${p.inj && p.inj.w ? '<em class="inj">' + p.inj.w + 'wk</em>' : p.sus ? '<em class="inj">SUSP</em>' : p.redshirting ? '<em>RS</em>' : ''}</td><td>${nfl ? FRCAP.fmt(FRCAP.hit(p.con)) : '$' + ((p.nil || 0) + (p.nilDeal || 0)).toFixed(2) + 'M'}</td></tr>`).join('')}</tbody></table>`;
  },
  bar(v) { return `<span class="mbar"><i style="width:${v}%;background:${v >= 66 ? '#3ddc84' : v >= 40 ? '#ffd23f' : '#ff4d6d'}"></i></span>`; },
  depthView(t) {
    const D = FR.depth(t);
    return `<p class="hint">Move players up or down. Benching a starter or promoting a backup triggers reactions from the players involved.</p><div class="depth-grid">${FRD.POS.map((pos) => `<div class="card dpos"><h4>${pos}</h4>${(D[pos] || []).map((p, i) => `<div class="dline ${i < (FRD.STARTERS[pos] || 1) ? 'st' : ''}">${this.face(p, 26)}<span data-p="${p.id}">${i + 1}. ${U.esc(FR.short(p))}</span>${this.ovr(p.ovr)}${p.inj && p.inj.w ? '<em class="inj">INJ</em>' : ''}<button data-x="dc" data-v="${p.id}" data-d="-1">▲</button><button data-x="dc" data-v="${p.id}" data-d="1">▼</button></div>`).join('')}</div>`).join('')}</div>`;
  },
  captView(t) { const R = FR.roster(t.id).sort((a, b) => b.ovr - a.ovr); return `<p class="hint">Up to 3 captains. Leaders and vocal players lift chemistry; captains who lose trust hurt it.</p><table class="tbl"><tbody>${R.slice(0, 30).map((p) => `<tr><td>${this.face(p, 28)}</td><td>${p.pos}</td><td data-p="${p.id}"><b>${U.esc(FR.name(p))}</b></td><td>${p.pers.join(', ')}</td><td>${this.bar(p.tr)}</td><td><button class="btn sm ${(t.capts || []).includes(p.id) ? 'gold' : 'ghost'}" data-x="capt" data-v="${p.id}">${(t.capts || []).includes(p.id) ? 'CAPTAIN' : 'Make captain'}</button></td></tr>`).join('')}</tbody></table>`; },
  devView(t) { const R = FR.roster(t.id).sort((a, b) => (b.dlt || 0) - (a.dlt || 0)); return `<p class="hint">Last offseason's development. Potential is a ceiling, not a promise: development depends on age, trait, playing time, coaching and training — and some players break out late.</p><table class="tbl"><thead><tr><th></th><th>POS</th><th>NAME</th><th>AGE</th><th>OVR</th><th>CHANGE</th><th>POT</th><th>DEV</th></tr></thead><tbody>${R.map((p) => `<tr data-p="${p.id}"><td>${this.face(p, 26)}</td><td>${p.pos}</td><td>${U.esc(FR.name(p))}${p.breakout === FR.U.year - 1 || p.breakout === FR.U.year ? ' <em class="up">BREAKOUT</em>' : ''}</td><td>${p.age}</td><td>${this.ovr(p.ovr)}</td><td class="${(p.dlt || 0) > 0 ? 'up' : (p.dlt || 0) < 0 ? 'dn' : ''}">${p.dlt > 0 ? '+' : ''}${p.dlt || 0}</td><td>${this.potL(p)}</td><td>${this.dev(p)}</td></tr>`).join('')}</tbody></table>`; },
  // ------------------------------------------------------------------ player card
  playerCard(id) {
    const p = FR.P(id); if (!p) return; const t = FR.T(p.team), mine = p.team === FR.U.user.team, nfl = p.team && p.team[0] === 'N';
    const W = FRD.W[p.pos], keys = Object.keys(W).sort((a, b) => W[b] - W[a]);
    const car = p.car.slice().reverse(), lineFor = (s) => FR.statLine(p.pos, s);
    const tot = (lv) => FR.careerTotals(p, lv);
    const html = `<div class="pcard-big" style="--c1:${t ? t.c1 : '#333'};--c2:${t ? t.c2 : '#ddd'}">
      <div class="pc-head"><div class="pc-port" data-lookwrap='${JSON.stringify({ c1: t ? t.c1 : '#3a3f4a', c2: t ? t.c2 : '#ddd', num: p.num, w: p.wt, hin: p.ht, pos: p.pos, name: p.ln, size: 170 }).replace(/'/g, '&#39;')}'><span class="lk-face">${APPEAR.player(p.ap, { c1: t ? t.c1 : '#3a3f4a', c2: t ? t.c2 : '#ddd', num: p.num, w: p.wt, hin: p.ht, pos: p.pos, name: p.ln, size: 170 })}</span><button class="lk-edit big" data-look="${p.ap}" data-lookname="${U.esc(FR.name(p))}" title="Set this player's look">✎ LOOK</button></div>
        <div class="pc-id"><div class="kicker">${t ? U.esc(t.name) : p.team === 'HS' ? U.esc(p.hs) : p.team === 'FA' ? 'FREE AGENT' : ''} · #${p.num}</div><h2>${U.esc(FR.name(p))}</h2>
          <div class="pc-tags"><span>${FRD.POS_NAME[p.pos]}</span><span>${Math.floor(p.ht / 12)}'${p.ht % 12}" · ${p.wt} lb</span><span>${p.yr ? this.cls(p) : 'Age ' + p.age}</span><span>${U.esc(p.city)}, ${p.home}</span>${p.stars ? '<span>' + this.stars(p.stars) + '</span>' : ''}</div>
          <div class="pc-big"><div><small>OVR</small>${this.ovr(p.ovr)}</div><div><small>POTENTIAL</small><b>${mine || nfl ? this.potL(p) : '?'}</b></div><div><small>DEV</small>${mine ? this.dev(p) : '<b>?</b>'}</div><div><small>MORALE</small><b>${p.mor}</b></div>${mine ? `<div><small>TRUST</small><b>${p.tr}</b></div>` : ''}</div>
          <div class="pc-pers">${p.pers.map((x) => `<em>${x}</em>`).join('')}</div></div></div>
      <div class="grid2"><div><h4>ATTRIBUTES</h4><div class="attrs">${keys.map((k) => `<div class="attr"><span>${ATTR_NAMES[k] || k}</span><div class="bar"><div style="width:${p.r[k]}%"></div></div><b>${p.r[k]}</b></div>`).join('')}</div></div>
        <div><h4>${FR.U.year} SEASON</h4><p class="statline">${lineFor(p.st) || 'No stats'}</p>
          <h4>CAREER</h4><table class="tbl sm"><tbody>${car.map((c) => `<tr><td>${c.y}</td><td>${U.esc(c.t)}</td><td>${c.l === 'N' ? 'NFL' : 'COL'}</td><td>${lineFor(c.s)}</td></tr>`).join('') || '<tr><td class="dim">—</td></tr>'}</tbody></table>
          ${['C', 'N'].map((lv) => { const T = tot(lv); return T.att || T.car || T.rec || T.tkl ? `<p class="dim"><b>${lv === 'N' ? 'NFL' : 'College'} totals:</b> ${lineFor(T)}</p>` : ''; }).join('')}
          ${p.aw.length ? `<h4>AWARDS</h4><div class="aw-list">${p.aw.slice(-10).map((a) => `<span>🏆 ${U.esc(a)}</span>`).join('')}</div>` : ''}
          ${p.dr ? `<p class="dim">${p.dr.udfa ? 'Undrafted free agent' : `Drafted ${p.dr.y}: Round ${p.dr.rd}, pick ${p.dr.pk} by ${p.dr.team}`}${p.col ? ' · College: ' + p.col : ''}</p>` : ''}
          ${p.recruited ? `<p class="dim">Recruited ${p.recruited.y}: ${p.recruited.stars}★, No. ${p.recruited.nat} nationally</p>` : ''}
          ${p.transfers ? `<p class="dim">Transfers: ${p.transfers.map((x) => x.y + ' ' + x.from + '→' + x.to).join(', ')}</p>` : ''}
          ${nfl && p.con ? `<h4>CONTRACT</h4><p>${p.con.yrs} yrs · ${FRCAP.fmt(p.con.aav)}/yr · ${FRCAP.left(p.con)} left · cap hit ${FRCAP.fmt(FRCAP.hit(p.con))} · dead if cut ${FRCAP.fmt(FRCAP.dead(p.con))}${p.con.rookie ? ' · rookie deal' : ''}${p.con.tag ? ' · franchise tag' : ''}</p>` : ''}
          ${p.inj && p.inj.w ? `<p class="inj">Injured: ${U.esc(p.inj.t)} · ${p.inj.w} weeks</p>` : ''}</div></div>
      ${mine ? `<div class="row wrap">${FR.U.user.role !== 'GM' || !nfl ? `<button class="btn" data-m="meet">Meeting</button><button class="btn" data-m="start">Make starter</button>` : ''}${!nfl && p.yr && !p.rs && (p.st.gp || 0) <= 4 ? `<button class="btn" data-m="rs">${p.redshirting ? 'Remove redshirt' : 'Redshirt'}</button>` : ''}${nfl && FR.U.user.role !== 'HC' ? `<button class="btn" data-m="ext">Extend</button><button class="btn" data-m="restr">Restructure</button><button class="btn" data-m="block">${p.block ? 'Off' : 'On'} trade block</button>` : ''}<button class="btn ghost" data-m="cut">${nfl ? 'Release' : 'Dismiss from team'}</button><button class="btn ghost" data-m="close">Close</button></div>` : `<div class="row"><button class="btn ghost" data-m="close">Close</button></div>`}</div>`;
    UI.modal(html, async (m) => {
      const t = FR.userTeam();
      if (m === 'meet') { UI.closeModal(); FRPEOPLE.queue({ k: 'dev', pid: p.id }); const ev = FR.U.inbox[FR.U.inbox.length - 1]; await FRSCENE.event(ev); return this.hub(); }
      if (m === 'start') { const before = FR.depth(t); const L = before[p.pos].map((x) => x.id).filter((x) => x !== p.id); L.unshift(p.id); t.dc[p.pos] = L; FRPEOPLE.depthChanged(t, before); UI.closeModal(); UI.toast(FR.name(p) + ' is now the starter'); return this.hub(); }
      if (m === 'rs') { p.redshirting = !p.redshirting; UI.closeModal(); return this.hub(); }
      if (m === 'ext') { UI.closeModal(); await this.negotiate(p, 'extend'); return this.hub(); }
      if (m === 'restr') { const s = FRCAP.restructure(p); UI.toast(s ? `Freed ${FRCAP.fmt(s)} of cap space this year` : 'Nothing to restructure'); UI.closeModal(); return this.hub(); }
      if (m === 'block') { p.block = !p.block; UI.closeModal(); return this.hub(); }
      if (m === 'cut') { UI.closeModal(); await FRUI2.release(p); return this.hub(); }
    });
  },
  teamPage(id) {
    const t = FR.T(id); if (!t) return; const R = FR.roster(id).sort((a, b) => b.ovr - a.ovr), u = FR.unitR(t), hc = FR.Co(t.hc);
    UI.modal(`<div class="team-page" style="--c1:${t.c1}"><div class="tp-head">${this.crest(t, 80)}<div><h2>${U.esc(t.name)}</h2><p>${t.rec.w}-${t.rec.l} · OVR ${u.ovr} · OFF ${Math.round(u.off)} · DEF ${Math.round(u.def)}${hc ? ' · HC ' + U.esc(hc.fn + ' ' + hc.ln) + ' (' + hc.w + '-' + hc.l + ')' : ''}</p><p class="dim">${t.hist.slice(-5).map((h) => h.y + ': ' + h.w + '-' + h.l + (h.champ ? ' 🏆' : '')).join(' · ')}</p></div></div>
      <table class="tbl sm"><tbody>${R.slice(0, 24).map((p) => `<tr data-p="${p.id}"><td>${this.face(p, 24)}</td><td>${p.pos}</td><td>${U.esc(FR.name(p))}</td><td>${this.ovr(p.ovr)}</td><td>${p.yr ? this.cls(p) : p.age}</td><td>${FR.statLine(p.pos, p.st)}</td></tr>`).join('')}</tbody></table><div class="row end">${FR.isNFL() && id[0] === 'N' && id !== FR.U.user.team && FR.U.user.role !== 'HC' ? `<button class="btn" data-m="trade">Trade with ${U.esc(t.abbr)}</button>` : ''}<button class="btn ghost" data-m="close">Close</button></div></div>`, (m) => { if (m === 'trade') { UI.closeModal(); FRUI2.tr = { ai: id, mine: [], theirs: [] }; this.hub('trade'); } });
    document.getElementById('modal').querySelectorAll('[data-p]').forEach((r) => r.onclick = () => this.playerCard(r.dataset.p));
  },
  // ------------------------------------------------------------------ season end shows
  async awardsShow() {
    const U_ = FR.U, q = (U_.awardsQueue || []).map((a) => ({ k: a.k, p: FR.P(a.id), c: FR.Co(a.id) })).filter((x) => x.p || x.c);
    const t = FR.userTeam(), mineOrBig = q.filter((x) => (x.p && x.p.team === t.id) || ['Heisman Trophy', 'MVP'].includes(x.k) || (x.c && x.c.id === U_.user.coach));
    for (const x of mineOrBig.slice(0, 5)) { const tm = x.p ? FR.T(x.p.team) : FR.T(x.c.team); if (typeof AWARDS !== 'undefined') await new Promise((res) => AWARDS.show([U_.year + ' ' + x.k], (x.p ? FR.name(x.p) : x.c.fn + ' ' + x.c.ln) + (tm ? ' · ' + tm.name : ''), tm ? tm.c1 : '#ffd23f', res)); }
    this.hub('home');
  },
  async signingShow() { const t = FR.userTeam(), top = FR.roster(t.id).filter((p) => p.recruited && p.recruited.y === FR.U.year && p.recruited.stars >= 4).sort((a, b) => a.recruited.nat - b.recruited.nat).slice(0, 3); for (const p of top) await FRSCENE.show({ bg: 'gym', title: 'NATIONAL SIGNING DAY', left: { seed: p.ap, c1: t.c1, c2: t.c2, num: p.num, w: p.wt, name: FR.name(p), sub: `${p.recruited.stars}★ ${p.pos} · No. ${p.recruited.nat} nationally`, smile: true }, lines: [`${U.esc(p.hs)} · ${p.city}, ${p.home}`, `${p.fn} signs his National Letter of Intent with ${t.name}.`], choices: [{ t: 'Welcome to the family' }] }, { team: t }); },
  // phase panels for the offseason home card
  phasePanel() {
    const U_ = FR.U, ph = U_.phase, t = FR.userTeam(), nfl = t.id[0] === 'N', last = U_.hist.seasons[U_.hist.seasons.length - 1];
    const card = (k, h, b, btn) => `<div class="card phase"><div class="kicker">${k}</div><h3>${h}</h3>${b}${btn || ''}</div>`;
    if (ph === 'awards') return card('SEASON COMPLETE', `${U_.year} IN REVIEW`, `<p>${last && last.sb ? 'Super Bowl: <b>' + U.esc(FR.T(last.sb).name) + '</b>. ' : ''}${last && last.cfp ? 'National champion: <b>' + U.esc(FR.T(last.cfp).name) + '</b>.' : ''}</p><div class="aw-list">${Object.entries((last || {}).awards || {}).slice(0, 18).map(([k, id]) => { const p = FR.P(id), c = FR.Co(id); return `<span ${p ? `data-p="${id}"` : ''}>🏆 <b>${U.esc(k)}</b> ${U.esc(p ? FR.name(p) + ' (' + FR.T(p.team).abbr + ')' : c ? c.fn + ' ' + c.ln : '')}</span>`; }).join('')}</div>`, `<button class="btn" data-act="replayAwards">Watch the awards</button>`);
    if (ph === 'carousel') return card('COACHING CAROUSEL', 'JOBS ARE OPENING UP', `<p>${(U_.vacancies || []).length} openings: ${(U_.vacancies || []).slice(0, 10).map((id) => U.esc(FR.T(id).name)).join(', ')}</p>${U_.user.fired ? '<p class="dn"><b>You were fired.</b> Interview for a new job on the Coach Career tab, or take the best remaining opening when you advance.</p>' : ''}<p>${(U_.offers || []).length ? `<b>${U_.offers.length} team${U_.offers.length > 1 ? 's want' : ' wants'} to interview you.</b>` : 'No interview requests this year.'}</p>`, `<button class="btn gold" data-tab="career">Go to Coach Career</button>`);
    if (ph === 'declare') { const L = Object.values(U_.players).filter((p) => p.declared && p.team === t.id); return card('NFL DRAFT DECLARATIONS', nfl ? 'THE DRAFT POOL IS SET' : `${L.length} OF YOUR PLAYERS ARE LEAVING`, nfl ? '<p>Underclassmen and seniors have declared. Scouting opens after re-signings.</p>' : `<div class="mini-list">${L.map((p) => `<div class="li" data-p="${p.id}">${this.face(p, 26)}<b>${U.esc(FR.name(p))}</b><em>${p.pos} · ${p.ovr} · ${p.yr >= 4 ? 'Senior' : 'Underclassman'}</em></div>`).join('') || '<p class="dim">Nobody.</p>'}</div>`); }
    if (ph === 'portal') return card('TRANSFER PORTAL', 'THE PORTAL IS OPEN', `<p>${(U_.portal || []).length} players in the portal.</p>`, nfl ? '' : `<button class="btn gold" data-tab="portal">Open the portal</button>`);
    if (ph === 'resign') return card('RE-SIGN PLAYERS', nfl ? 'EXPIRING CONTRACTS' : 'NFL TEAMS RE-SIGN PLAYERS', nfl ? `<div class="mini-list">${FRNFL.expiring(t).map((p) => `<div class="li"><span data-p="${p.id}">${this.face(p, 26)}<b>${U.esc(FR.name(p))}</b></span><em>${p.pos} · ${p.ovr} · age ${p.age} · wants ${FRCAP.fmt(FRCAP.demand(p, t).aav)}/yr</em>${p.resigned ? '<em class="up">SIGNED</em>' : `<button class="btn sm" data-act="resign" data-v="${p.id}">Negotiate</button><button class="btn sm ghost" data-act="tag" data-v="${p.id}">Tag ${FRCAP.fmt(FRCAP.tagValue(p.pos, U_.year + 1))}</button>`}</div>`).join('') || '<p class="dim">No expiring contracts.</p>'}</div><p class="hint">Unsigned players hit free agency when you advance.</p>` : '<p>NFL teams are deciding who to keep.</p>');
    if (ph === 'combine') return card('COMBINE & SCOUTING', 'NFL SCOUTING COMBINE', '<p>Scout prospects, review combine results and hold private interviews on the Draft tab.</p>', nfl ? `<button class="btn gold" data-tab="draft">Open draft board</button>` : '');
    if (ph === 'draft') { const D = U_.draft; const mine = D ? D.picks.filter((x) => FR.P(x.pid) && (x.col === t.abbr)) : []; return card('NFL DRAFT', `${D ? D.y : ''} NFL DRAFT`, nfl ? '<p>The war room is ready.</p>' : `<p>${mine.length ? 'Your former players drafted so far: ' + mine.map((x) => x.n + ' (Rd ' + x.r + ', ' + FR.T(x.t).abbr + ')').join(', ') : 'Your former players will hear their names called.'}</p>`, nfl ? `<button class="btn gold" data-tab="draft">Enter the war room</button>` : ''); }
    if (ph === 'fa') return card('FREE AGENCY', nfl ? 'FREE AGENCY IS OPEN' : 'NFL FREE AGENCY', nfl ? '<p>Make offers on the Free Agency tab. Players weigh money, winning, playing time and fit — and other teams are bidding too.</p>' : '<p>NFL teams are spending.</p>', nfl ? `<button class="btn gold" data-tab="fa">Open free agency</button>` : '');
    if (ph === 'signing') { const L = (U_.recruits || []).map((id) => FR.P(id)).filter((p) => p && p.ri && p.ri.com === t.id); return card('NATIONAL SIGNING DAY', `${L.length} COMMITS READY TO SIGN`, `<div class="mini-list">${L.slice(0, 12).map((p) => `<div class="li">${this.face(p, 26)}<b>${U.esc(FR.name(p))}</b><em>${p.stars}★ ${p.pos} · No. ${p.ri.nat}</em></div>`).join('')}</div>`); }
    if (ph === 'training') return card('OFFSEASON TRAINING', 'PLAYERS ARE DEVELOPING', '<p>Advance to run progression, retirements and the new recruiting class.</p>');
    if (ph === 'preseason') return card('PRESEASON', `${U_.year} IS ALMOST HERE`, `<p>Set your depth chart and captains, then start the season.</p>${nfl ? `<p>Roster: ${FR.roster(t.id).length}/53 · cap space ${FRCAP.fmt(FRCAP.space(t))}</p>` : `<p>Roster: ${FR.roster(t.id).length}</p>`}`);
    return '';
  },
};
