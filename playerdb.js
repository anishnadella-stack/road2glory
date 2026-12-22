'use strict';
// =====================================================================
//  PLAYER DATABASE + "REPRISE THE ROLE"
//  One searchable list built from the same data every mode uses: the CBC roster (high school),
//  REAL_CFB (college, Ourlads Dec 2026) and NFL_ROSTER (NFL starters). Pick a real player and his
//  career starts with his name, number, team, position, size and class. Ratings are estimated by
//  the game (no public source publishes them) — you can keep the estimate or customize.
// =====================================================================
const PLAYERDB = {
  // database position → playable career position (null = not playable yet)
  CPOS: { QB: 'QB', RB: 'HB', HB: 'HB', FB: 'HB', WR: 'WR', TE: 'WR', DE: 'DE', EDGE: 'DE', DT: 'DE', NT: 'DE', LB: 'LB', ILB: 'LB', MLB: 'LB', OLB: 'LB', WLB: 'LB', SLB: 'LB', CB: 'CB', NB: 'CB', S: 'CB', SS: 'CB', FS: 'CB', DB: 'CB', K: 'K', PK: 'K', OT: 'OL', OG: 'OL', C: 'OL', OL: 'OL', LT: 'OL', RT: 'OL', LG: 'OL', RG: 'OL' },
  note: { TE: 'plays the WR slot', DT: 'plays DE', NT: 'plays DE', S: 'plays CB', SS: 'plays CB', FS: 'plays CB', OLB: 'plays LB' },
  _all: null,
  all() {
    if (this._all) return this._all;
    const out = [], add = (o) => { o.cpos = this.CPOS[o.pos] || null; if (o.cpos && !POSITIONS[o.cpos]) o.cpos = null; o.id = o.lg + ':' + o.team + ':' + o.num + ':' + o.n; out.push(o); };
    // high school (CBC)
    // CBC: every player on the real roster sheet (CBC_ROSTER); two-way players use their first position
    const hsPos = { DL: 'DE', DB: 'CB', 'OL/DL': 'OL', 'TE/LB': 'TE' }, CL = { 2027: 'Sr.', 2028: 'Jr.', 2029: 'So.', 2030: 'Fr.' };
    for (const r of CBC_ROSTER.players) { let pos = hsPos[r.pos] || r.pos; if (r.pos === 'DL' && r.wt >= 250) pos = 'DT'; const top = Object.values(CBC_DEPTH).some((L) => L[0] && L[0][0] === r.n && L[0][1] === r.num); add({ n: r.n, first: r.first, last: r.last, num: r.num, pos, lg: 'hs', team: 'CBC', cls: CL[r.grad] + ' (' + r.grad + ')', ht: r.ht, wt: r.wt, st: top }); }
    // college (real rosters)
    if (typeof REAL_CFB !== 'undefined') for (const ab in REAL_CFB) {
      const R = REAL_CFB[ab], st = new Set(R.st || []);
      for (const row of R.rows) {
        const [num, nm, pos0, cls, ht, wt] = row.split('|'), [last, first] = nm.split(',').map((x) => x.trim()), H = +ht;
        let pos = pos0.split('/')[0].split('-')[0];
        const dc = { LT: 'OT', RT: 'OT', LG: 'OG', RG: 'OG', LDE: 'DE', RDE: 'DE', LEO: 'DE', RUSH: 'DE', JACK: 'DE', BUCK: 'DE', STUD: 'DE', EDGE: 'DE', LOLB: 'OLB', ROLB: 'OLB', LDT: 'DT', RDT: 'DT', MAC: 'LB', MACK: 'LB', ROVER: 'LB', STAR: 'S', CASH: 'S', BS: 'S', LCB: 'CB', RCB: 'CB', FCB: 'CB', BCB: 'CB', PT: 'P', DL: 'DT' }[pos]; if (dc) pos = dc;
        add({ n: (first ? first + ' ' : '') + last, first: first || '', last, num: +num, pos, lg: 'college', team: ab, cls, ht: H ? Math.floor(H / 1000) * 12 + Math.floor((H % 1000) / 10) : null, wt: +wt || null, st: st.has(nm.trim()) });
      }
    }
    // NFL: every Madden 26 player (NFLDB)
    if (typeof NFLDB !== 'undefined' && NFLDB.ok()) for (const ab of NFLDB.teams()) for (const p of NFLDB.players(ab)) add({ n: p.n, first: p.first, last: p.last, num: p.num, pos: p.pos === 'HB' ? 'RB' : p.pos, lg: 'nfl', team: ab, cls: 'Madden ' + p.ovr, ht: p.ht, wt: p.wt, st: NFLDB.at(ab, p.pos).indexOf(p) < ({ WR: 3, DE: 2, DT: 2, LB: 3, CB: 2, S: 2, OT: 2, OG: 2 }[p.pos] || 1), m: p });
    else if (typeof NFL_ROSTER !== 'undefined') for (const ab in NFL_ROSTER) { const R = NFL_ROSTER[ab]; for (const g in R) { const v = R[g]; for (const [n, num] of Array.isArray(v[0]) ? v : [v]) add({ n, num, pos: g, lg: 'nfl', team: ab, cls: '', st: true }); } }
    for (const o of out) if (!o.first) { const p = o.n.split(' '); o.first = p[0]; o.last = p.slice(1).join(' ') || p[0]; }
    return (this._all = out);
  },
  search(q, f = {}) {
    q = (q || '').trim().toLowerCase();
    return this.all().filter((o) => (!q || o.n.toLowerCase().includes(q)) && (!f.lg || f.lg === 'all' || o.lg === f.lg) && (!f.team || o.team === f.team) && (!f.pos || f.pos === 'all' || o.cpos === f.pos || o.pos === f.pos) && (!f.playable || o.cpos))
      .sort((a, b) => (b.st - a.st) || a.n.localeCompare(b.n));
  },
  teamName(o) { return o.lg === 'hs' ? 'CBC Cadets (HS)' : o.lg === 'college' ? (COLLEGE_BY[o.team] || { name: o.team }).name : NFL.tname(o.team); },
  teamObj(o) { return o.lg === 'hs' ? { abbr: 'CBC', c1: CBC.c1, c2: CBC.c2 } : o.lg === 'college' ? Object.assign({ lg: 'college' }, COLLEGE_BY[o.team]) : Object.assign({ lg: 'nfl' }, NFL_BY[o.team]); },
  yearOf(o) { const c = String(o.cls).replace('RS ', '').replace(/\..*/, '').split('/')[0].toUpperCase(); return { FR: 1, SO: 2, JR: 3, SR: 4, GR: 4 }[c] || 1; },
  // estimated star rating / overall for a real player
  estimate(o) {
    if (o.lg === 'nfl') return { stars: 5, ovr: o.m ? o.m.ovr : o.pos === 'QB' ? 84 : 80, madden: !!o.m };
    if (o.lg === 'hs') return { stars: o.st ? 3 : 2, ovr: null };
    const t = COLLEGE_BY[o.team] || { p: 3 }, y = this.yearOf(o);
    const stars = U.clamp(Math.round(1.2 + t.p * 0.45 + (o.st ? 1 : 0) + (y >= 3 ? 0.4 : 0)), 2, 5);
    return { stars, ovr: U.clamp(Math.round(62 + t.p * 2.6 + (o.st ? 5 : -2) + (y - 2) * 1.5), 55, 88) };
  },
  arch(o) {
    const L = ARCHETYPES[o.cpos] || []; if (!L.length) return null;
    // size decides the build: bigger players get the power archetype (last), smaller the speed one (first)
    if (o.wt && o.cpos !== 'QB') { const w = { HB: [200, 220], WR: [185, 205], DE: [250, 275], LB: [225, 240], CB: [185, 198], OL: [300, 315] }[o.cpos]; if (w) return o.wt >= w[1] ? L[L.length - 1].id : o.wt <= w[0] ? L[0].id : L[Math.floor(L.length / 2)].id; }
    return L[0].id;
  },
  // ---------------- UI ----------------
  screen(st = {}) {
    st.lg = st.lg || 'all'; st.pos = st.pos || 'all';
    const L = this.search(st.q, { lg: st.lg, pos: st.pos, team: st.team }).slice(0, 80), teams = [...new Set(this.all().filter((o) => st.lg === 'all' || o.lg === st.lg).map((o) => o.lg + ':' + o.team))];
    UI.render(`<div class="page pdb"><div class="page-head"><div><div class="kicker">NEW CAREER · REPRISE THE ROLE</div><h2>PLAY AS A REAL PLAYER</h2></div><button class="btn ghost" id="back">Back</button></div>
      <div class="card"><div class="row wrap"><input id="pq" placeholder="Search a name — e.g. Jaleel Walker" value="${U.esc(st.q || '')}" style="flex:1;min-width:240px">
        <select id="plg"><option value="all">All levels</option><option value="hs" ${st.lg === 'hs' ? 'selected' : ''}>High school (CBC)</option><option value="college" ${st.lg === 'college' ? 'selected' : ''}>College</option><option value="nfl" ${st.lg === 'nfl' ? 'selected' : ''}>NFL</option></select>
        <select id="pteam"><option value="">All teams</option>${teams.map((k) => { const [lg, ab] = k.split(':'); return `<option value="${ab}" ${st.team === ab ? 'selected' : ''}>${lg === 'hs' ? 'CBC (HS)' : lg === 'college' ? U.esc((COLLEGE_BY[ab] || { name: ab }).name) : U.esc(NFL.tname(ab))}</option>`; }).join('')}</select>
        <select id="ppos"><option value="all">All positions</option>${['QB', 'HB', 'WR', 'OL', 'DE', 'LB', 'CB', 'K'].filter((p) => POSITIONS[p]).map((p) => `<option ${st.pos === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        <p class="dim">${this.all().length} players in the database: the CBC roster, real rosters for 31 college programs (Ourlads, Dec 2026) and every NFL team's starters. Grayed-out players play a position the career mode doesn't support yet.</p></div>
      <div class="pdb-list">${L.map((o) => `<button class="pdb-row ${o.cpos ? '' : 'off'}" data-pid="${U.esc(o.id)}" ${o.cpos ? '' : 'disabled'}>${BRANDING.logo(this.teamObj(o), 34, { k: 'db' })}<b>#${o.num} ${U.esc(o.n)}</b><span>${o.pos}${o.cpos && o.cpos !== o.pos ? ' → ' + o.cpos : ''}</span><span>${U.esc(this.teamName(o))}</span><span>${U.esc(o.cls || (o.lg === 'nfl' ? 'NFL' : ''))}${o.st ? ' · starter' : ''}</span></button>`).join('') || '<p class="dim">No players match.</p>'}</div></div>`);
    const $ = (id) => document.getElementById(id), re = () => this.screen({ q: $('pq').value, lg: $('plg').value, pos: $('ppos').value, team: $('pteam').value });
    $('back').onclick = () => CAREER.title();
    $('pq').oninput = U.debounce ? U.debounce(re, 250) : re; ['plg', 'ppos', 'pteam'].forEach((id) => { $(id).onchange = re; });
    const q = $('pq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length);
    UI.app().onclick = (e) => { const b = e.target.closest('[data-pid]'); if (!b || b.disabled) return; this.profile(this.all().find((o) => o.id === b.dataset.pid), st); };
  },
  profile(o, st) {
    const est = this.estimate(o), t = this.teamObj(o), arch = this.arch(o), L = ARCHETYPES[o.cpos];
    UI.modal(`<div class="story"><div class="kicker">${U.esc(this.teamName(o)).toUpperCase()} · ${o.lg === 'hs' ? 'HIGH SCHOOL' : o.lg === 'college' ? 'COLLEGE' : 'NFL'}</div>
      <div class="row" style="align-items:center;gap:16px">${BRANDING.logo(t, 72, { k: 'pf' })}${APPEAR.portrait(APPEAR.seedFor(o.first, o.last), { c1: t.c1, c2: t.c2, num: o.num, w: o.wt || 210, size: 96 })}<div><h2 style="margin:0">#${o.num} ${U.esc(o.n)}</h2>
      <p>${o.pos}${this.note[o.pos] ? ' (' + this.note[o.pos] + ')' : ''} · ${o.cls ? U.esc(o.cls) + ' · ' : ''}${o.ht ? Math.floor(o.ht / 12) + "'" + (o.ht % 12) + '" · ' : ''}${o.wt ? o.wt + ' lb · ' : ''}${o.st ? 'first string' : 'depth'}</p></div></div>
      <label>Archetype <select id="rArch">${L.map((a) => `<option value="${a.id}" ${a.id === arch ? 'selected' : ''}>${U.esc(a.name)}</option>`).join('')}</select></label>
      <label>Ratings <select id="rKeep"><option value="keep">${est.madden ? `Keep his Madden 26 ratings (${est.ovr} OVR)` : `Keep his estimated ratings (${est.stars}★${est.ovr ? ' · about ' + est.ovr + ' OVR' : ''})`}</option><option value="custom">Customize: start as a ${'★'.repeat(Math.max(2, est.stars - 1))} and build him up</option></select></label>
      <p class="dim">Saves to the first empty career slot. If every slot is taken you'll choose which save to free first — nothing is overwritten.</p>
      <p class="dim">You'll take his place on the ${U.esc(this.teamName(o))} roster${o.lg === 'college' ? ' in his current class' : o.lg === 'nfl' ? ' as a veteran under contract' : ''}. ${est.madden ? 'Ratings: Madden NFL 26 final ratings (leaguestation.com). Age and contract are estimated.' : 'Ratings are the game\'s estimate, not official data.'}</p>
      <div class="choices"><button class="btn gold" data-m="go">START AS ${U.esc(o.n.toUpperCase())}</button><button class="btn ghost" data-m="no">Back</button></div></div>`, async (m) => {
      if (m !== 'go') { UI.closeModal(); return; }
      const keep = document.getElementById('rKeep').value === 'keep', a = document.getElementById('rArch').value;
      UI.closeModal(); CAREER.newGate((slot) => this.start(o, { keep, arch: a, slot }), 'before starting as ' + o.n);
    });
  },
  // opt.slot: a slot the caller verified empty (CAREER.newGate). The career is claimed there once it is built: a new
  // identity, first write confirmed by the account. Without a slot (tests, tools) the career is a scratch career that never saves.
  start(o, opt) {
    const C = this.build(o, opt);
    if (opt.slot) SAVE.createIn(C, opt.slot).then((r) => { if (!r.ok && CAREER.C === C) { UI.toast(r.why === 'occupied' ? 'Slot ' + opt.slot + ' was just taken — nothing was overwritten. Start again.' : 'Your account can\'t be reached — this career was not created.'); CAREER.C = null; CAREER.title(); } });
    return C;
  },
  build(o, opt) {
    const est = this.estimate(o), stars = opt.keep ? est.stars : Math.max(2, est.stars - 1);
    const C = CAREER.newCareer({ reprise: o, stars, pos: o.cpos, arch: opt.arch, first: o.first, last: o.last, num: o.num, height: o.ht ? Math.floor(o.ht / 12) + "'" + (o.ht % 12) + '"' : POSITIONS[o.cpos].ht, weight: o.wt || POSITIONS[o.cpos].wt, slot: opt.slot });
    C.reprise = { id: o.id, n: o.n, team: o.team, lg: o.lg, pos: o.pos, keep: opt.keep, st: !!o.st }; CAREER.C = C;
    if (o.cpos === 'OL' && typeof OLINE !== 'undefined') OLINE.assign(C, o.pos);
    C.story.queue = C.story.queue || [];
    if (o.lg === 'hs') { CAREER.offerTutorial(); return C; }
    if (o.lg === 'college') {
      if (opt.keep && est.ovr) this.lift(C, est.ovr - 4); // college freshmen-year ratings, then his class adds years
      CAREER.startCollege(C, o.team, false);
      const y = this.yearOf(o); if (y > 1) this.advanceClass(C, y, o);
      return C;
    }
    // NFL veteran: skip the draft, start in camp with his team
    if (opt.keep && o.m) this.madden(C, o.m); else if (opt.keep) this.lift(C, est.ovr);
    this.startPro(C, o);
    return C;
  },
  // his real Madden 26 attributes become the career ratings (every attribute the career uses has a Madden match)
  madden(C, m) { const P = C.player; for (const k in P.ratings) if (m.R[k] != null) P.ratings[k] = m.R[k]; P.madden = { ovr: m.ovr, ed: MADDEN26.edition }; },
  // raise ratings until the overall reaches a target (keeps the archetype shape)
  lift(C, target) { const P = C.player, keys = POSITIONS[P.pos].key; let guard = 0; while (CAREER.ovr(C) < target && guard++ < 60) { for (const k of keys) P.ratings[k] = Math.min(99, P.ratings[k] + 1); if (guard % 2) for (const k in P.ratings) P.ratings[k] = Math.min(99, P.ratings[k] + 1); } },
  // a real upperclassman: previous college seasons are part of his history (stats generated from his estimate)
  advanceClass(C, y, o) {
    const c = C.col, P = C.player, rs = /^RS/.test(o.cls) || /GR/.test(o.cls);
    for (let i = 1; i < y; i++) {
      const yr = C.calYear - (y - i), g = U.clamp(52 + (P.stars - 2) * 5 + i * 4, 40, 92), st = {}, gp = o.st || i > 1 ? 12 : 6;
      for (let k = 0; k < gp; k++) TEAMSTATS.sum(st, CAREER.fakeStats(P.pos, U.clamp(g + U.gauss() * 6, 30, 99)));
      c.history.push({ year: yr, school: c.abbr, cls: ['FR', 'SO', 'JR', 'SR'][i - 1], w: 8, l: 4, st, note: 'before you took over (estimated)' }); TEAMSTATS.sum(c.career, st);
    }
    c.year = y; c.seasons = y - 1; c.rsUsed = rs; P.age = 17 + y + (rs ? 1 : 0);
    COLLEGE.depthEval(C, true); SAVE.autosave(C); COLLEGE.hub();
  },
  startPro(C, o) {
    const T = NFL_BY[o.team];
    C.col = { abbr: null, year: 4, seasons: 4, depth: 'Starter', history: [], awards: [], career: {}, cash: 0, invest: 0, walkOn: false };
    C.calYear = 2026; C.draft = { year: 2027 }; C.proAge0 = 26;
    const go = () => {
      // NFL.begin prepares the pro career; then skip combine & draft
      NFL.beginQuiet = true; NFL.begin(C); NFL.beginQuiet = false;
      C.pro.team = o.team; C.pro.exp = 4; C.pro.round = 1; C.pro.age = 26; C.pro.vet = true;
      const apy = U.clamp(2 + (CAREER.ovr(C) - 70) * 1.4, 1.2, o.pos === 'QB' ? 55 : 30);
      NFL.setContract(C, { team: o.team, years: 3, apy, total: apy * 3, bonus: apy * 0.6, guar: 0.5, rookie: false, option: false, start: C.calYear });
      C.pro.awards.push(`${C.calYear}: Reprising the role of ${o.n} (${T.city} ${T.name})`);
      CAREER.release(`${o.n} reports to ${T.city} ${T.name} camp`, `The ${o.pos} begins the ${C.calYear} season with the ${T.name}.`, null, 'team');
      C.phase = 'nfl-camp'; SAVE.autosave(C); NFL.camp();
    };
    go();
  },
};
