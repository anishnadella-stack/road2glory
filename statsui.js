'use strict';
// =====================================================================================
//  LEAGUE STATISTICS CENTER + AWARD RACES (career hub tabs). Every number is read from
//  LEAGUE (the shared season database) through LEAGUE.players / LEAGUE.teams / LEAGUE.race.
// =====================================================================================
const LSTATS = {
  st: { view: 'players', cat: 'passing', tcat: 'offense', scope: 'season', year: null, conf: '', team: '', pos: '', sort: null, n: 50, lg: null },
  // column specs: h = header, v = value fn (season line s, player p), f = format, q = needs a qualifier
  COLS: (() => {
    const F = () => LEAGUE.F, n = (k) => (s) => s[k] || 0, i = 0, one = 1, pct = 'pct';
    return {
      passing: { pos: 'QB', def: 'pyd', min: (s, g) => (s.att || 0) >= Math.max(12, g * 10), cols: [['CMP', 'cmp', n('cmp'), i], ['ATT', 'att', n('att'), i], ['CMP%', 'cpct', (s) => F().pct(s.cmp || 0, s.att || 0), one, 1], ['YDS', 'pyd', n('pyd'), i], ['TD', 'ptd', n('ptd'), i], ['INT', 'int', n('int'), i], ['Y/A', 'ypa', (s) => F().ypa(s), one, 1], ['RATE', 'rate', (s) => LSTATS.st.lg === 'C' ? F().eff(s) : F().rate(s), one, 1], ['SCK', 'sacked', n('sacked'), i]] },
      rushing: { def: 'ryd', min: (s, g) => (s.car || 0) >= Math.max(10, g * 6), cols: [['CAR', 'car', n('car'), i], ['YDS', 'ryd', n('ryd'), i], ['YPC', 'ypc', (s) => F().ypc(s), one, 1], ['TD', 'rtd', n('rtd'), i], ['LNG', 'rLng', n('rLng'), i], ['REC', 'rec', n('rec'), i], ['REC YDS', 'recyd', n('recyd'), i], ['REC TD', 'rectd', n('rectd'), i], ['SCRIM', 'scrim', (s) => F().scrim(s), i]] },
      receiving: { def: 'recyd', min: (s, g) => (s.rec || 0) >= Math.max(6, g * 2.5), cols: [['REC', 'rec', n('rec'), i], ['TGT', 'tgt', n('tgt'), i], ['CATCH%', 'ctch', (s) => F().pct(s.rec || 0, s.tgt || 0), one, 1], ['YDS', 'recyd', n('recyd'), i], ['Y/R', 'ypr', (s) => F().ypr(s), one, 1], ['TD', 'rectd', n('rectd'), i], ['YAC', 'yac', n('yac'), i], ['LNG', 'recLng', n('recLng'), i], ['20+', 'big', n('big'), i]] },
      defense: { def: 'tkl', cols: [['TOT', 'tkl', n('tkl'), i], ['SOLO', 'solo', (s) => F().solo(s), i], ['AST', 'ast', n('ast'), i], ['SCK', 'sck', n('sck'), one], ['TFL', 'tfl', n('tfl'), i], ['INT', 'dint', n('dint'), i], ['PD', 'pd', n('pd'), i], ['FF', 'ff', n('ff'), i], ['FR', 'fr', n('fr'), i], ['TD', 'dtd', n('dtd'), i], ['PRS', 'prs', n('prs'), i]] },
      kicking: { pos: 'K', def: 'fgm', cols: [['FGM', 'fgm', n('fgm'), i], ['FGA', 'fga', n('fga'), i], ['FG%', 'fgp', (s) => F().pct(s.fgm || 0, s.fga || 0), one, 1], ['LNG', 'fgLng', n('fgLng'), i], ['XPM', 'xpm', n('xpm'), i], ['XPA', 'xpa', n('xpa'), i], ['KO', 'ko', n('ko'), i], ['TB', 'ktb', n('ktb'), i]] },
      punting: { pos: 'P', def: 'pavg', min: (s) => (s.punts || 0) >= 5, cols: [['PUNTS', 'punts', n('punts'), i], ['YDS', 'puntyd', n('puntyd'), i], ['AVG', 'pavg', (s) => s.punts ? s.puntyd / s.punts : 0, one, 1], ['NET', 'pnet', (s) => s.punts ? (s.puntnet || 0) / s.punts : 0, one, 1], ['TB', 'ptb', n('ptb'), i]] },
      returns: { def: 'kryd', cols: [['KR', 'krt', n('krt'), i], ['KR YDS', 'kryd', n('kryd'), i], ['KR AVG', 'kravg', (s) => s.krt ? s.kryd / s.krt : 0, one, 1], ['KR TD', 'krtd', n('krtd'), i], ['PR', 'prt', n('prt'), i], ['PR YDS', 'pryd', n('pryd'), i], ['PR AVG', 'pravg', (s) => s.prt ? s.pryd / s.prt : 0, one, 1], ['RET YDS', 'rety', (s) => (s.kryd || 0) + (s.pryd || 0), i]] },
    };
  })(),
  TCOLS: {
    offense: { def: 'ppg', cols: [['G', 'g', (s) => s.g, 0], ['W-L', 'w', (s) => s.w, 'wl'], ['PTS', 'pf', (s) => s.pf, 0], ['PPG', 'ppg', (s) => s.pf / s.g, 1], ['YDS', 'yds', (s) => s.yds, 0], ['YPG', 'ypg', (s) => s.yds / s.g, 1], ['PASS', 'pyds', (s) => s.pyds, 0], ['RUSH', 'ryds', (s) => s.ryds, 0], ['Y/PLAY', 'ypp', (s) => s.plays ? s.yds / s.plays : 0, 1], ['3RD%', 'c3p', (s) => s.a3 ? s.c3 / s.a3 * 100 : 0, 1], ['4TH%', 'c4p', (s) => s.a4 ? s.c4 / s.a4 * 100 : 0, 1], ['RZ TD%', 'rzp', (s) => s.rz ? s.rzt / s.rz * 100 : 0, 1], ['TO', 'to', (s) => s.to, 0, -1]] },
    defense: { def: 'papg', asc: true, cols: [['PA', 'pa', (s) => s.pa, 0, -1], ['PA/G', 'papg', (s) => s.pa / s.g, 1, -1], ['YDS ALW', 'oyds', (s) => s.oyds, 0, -1], ['PASS ALW', 'opyds', (s) => s.opyds, 0, -1], ['RUSH ALW', 'oryds', (s) => s.oryds, 0, -1], ['SACKS', 'sacks', (s) => s.sacks, 0], ['INT', 'dint', (s) => s.dint || 0, 0], ['FF', 'ff', (s) => s.ff || 0, 0], ['TAKEAWAYS', 'oto', (s) => s.oto, 0], ['OPP 3RD%', 'o3p', (s) => s.oa3 ? s.oc3 / s.oa3 * 100 : 0, 1, -1], ['OPP RZ TD%', 'orzp', (s) => s.orz ? s.orzt / s.orz * 100 : 0, 1, -1]] },
    other: { def: 'tod', cols: [['TOP/G', 'topg', (s) => s.top / s.g, 'top'], ['PEN', 'pen', (s) => s.pen, 0, -1], ['PEN YDS', 'peny', (s) => s.peny, 0, -1], ['TO DIFF', 'tod', (s) => s.oto - s.to, 'pm'], ['FG%', 'fgp', (s) => s.fga ? s.fgm / s.fga * 100 : 0, 1], ['XP%', 'xpp', (s) => s.xpa ? s.xpm / s.xpa * 100 : 0, 1], ['NET PUNT', 'npunt', (s) => s.punts ? s.puntnet / s.punts : 0, 1], ['RET TD', 'krtd', (s) => s.krtd || 0, 0]] },
  },
  CATS: [['passing', 'Passing'], ['rushing', 'Rushing'], ['receiving', 'Receiving'], ['defense', 'Defense'], ['kicking', 'Kicking'], ['punting', 'Punting'], ['returns', 'Returns']],
  fmt(v, f) { if (f === 'top') { const m = Math.floor(v / 60), s = Math.round(v % 60); return m + ':' + String(s).padStart(2, '0'); } if (f === 'pm') return (v > 0 ? '+' : '') + v; if (f === 1) return (Math.round(v * 10) / 10).toFixed(1); return Math.round(v).toLocaleString(); },
  logo(t, sz) { return BRANDING.logo(Object.assign({ lg: t.id[0] === 'N' ? 'nfl' : 'college' }, t), sz || 22); },
  wait(C) { LEAGUE.load(C).then(() => { const el = document.getElementById('hubBody'); if (el && CAREER.C === C) el.innerHTML = (this.st.lastTab === 'races' ? CAREER.tab_races : CAREER.tab_league).call(CAREER); }); return `<div class="card"><h4>LEAGUE DATABASE</h4><p class="dim">Loading the league database for this career…</p></div>`; },
  years() { const L = LEAGUE.U.lg, ys = new Set([L.year]); for (const y in L.teamHist) ys.add(+y); return [...ys].sort((a, b) => b - a); },
  // ---------------- players / teams tab ----------------
  html(C) {
    if (!LEAGUE.lgOf(C)) return '<div class="card"><p class="dim">League statistics start in college.</p></div>';
    if (!LEAGUE.ready(C)) return this.wait(C);
    const S = this.st; S.lastTab = 'league'; if (S.cid !== C.lgId) { Object.assign(S, { cid: C.lgId, lg: null, year: null, conf: '', team: '', pos: '', sort: null, n: 50 }); } // filters belong to one career
    if (!S.lg) S.lg = LEAGUE.lgOf(C); if (!S.year) S.year = LEAGUE.U.lg.year;
    const lg = S.lg, U_ = LEAGUE.U, teams = Object.values(U_.teams).filter((t) => t.id[0] === lg).sort((a, b) => a.abbr.localeCompare(b.abbr));
    const confs = [...new Set(teams.map((t) => t.conf))].filter(Boolean).sort();
    const btn = (k, v, label, on) => `<button class="chip ${on ? 'on' : ''}" data-ls="${k}" data-v="${v}">${label}</button>`;
    const sel = (k, opts, cur) => `<select onchange="LSTATS.set('${k}', this.value)">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${U.esc(String(l))}</option>`).join('')}</select>`;
    let body;
    if (S.view === 'teams') body = this.teamTable(lg); else body = this.playerTable(lg);
    return `<div class="lstats">
      <div class="ls-bar">${btn('lg', 'N', 'NFL', lg === 'N')}${btn('lg', 'C', 'COLLEGE', lg === 'C')}<span class="ls-sep"></span>${btn('view', 'players', 'PLAYERS', S.view === 'players')}${btn('view', 'teams', 'TEAMS', S.view === 'teams')}</div>
      <div class="ls-bar">${S.view === 'players' ? this.CATS.map(([k, n]) => btn('cat', k, n, S.cat === k)).join('') : [['offense', 'Offense'], ['defense', 'Defense'], ['other', 'Other']].map(([k, n]) => btn('tcat', k, n, S.tcat === k)).join('')}</div>
      <div class="ls-bar ls-filt">
        <label>Season ${sel('year', this.years().map((y) => [y, y]), S.year)}</label>
        ${S.view === 'players' ? `<label>Totals ${sel('scope', [['season', 'Single season'], ['career', 'Career (' + (lg === 'N' ? 'NFL' : 'college') + ' only)']], S.scope)}</label>` : ''}
        <label>${lg === 'N' ? 'Conference' : 'Conference'} ${sel('conf', [['', lg === 'N' ? 'NFL (all)' : 'Nation (all)']].concat(confs.map((c) => [c, lg === 'C' && typeof CONF_NAMES !== 'undefined' ? CONF_NAMES[c] || c : c])), S.conf)}</label>
        ${S.view === 'players' ? `<label>Team ${sel('team', [['', 'All teams']].concat(teams.filter((t) => !S.conf || t.conf === S.conf).map((t) => [t.abbr, t.abbr + ' · ' + t.name])), S.team)}</label>
        <label>Position ${sel('pos', [['', 'All']].concat(['QB', 'HB', 'WR', 'TE', 'OL', 'DL', 'DE', 'DT', 'LB', 'DB', 'CB', 'S', 'K', 'P'].map((p) => [p, p])), S.pos)}</label>` : ''}
      </div>${body}
      <p class="dim small">Every figure comes from the league's simulated and played games (one shared database), updated after each week. Click a column heading to sort; click again to reverse.</p></div>`;
  },
  sortOf(def, asc) { const S = this.st; if (!S.sort || !S.sort.valid) S.sort = { k: def, dir: asc ? 1 : -1, valid: true }; return S.sort; },
  playerTable(lg) {
    const S = this.st, spec = this.COLS[S.cat], sort = this.sortOf(spec.def);
    const o = { lg, scope: S.scope, year: S.year, conf: S.conf, team: S.team, pos: S.pos || spec.pos || '' };
    if (S.cat === 'passing' && !S.pos) o.pos = 'QB';
    let rows = LEAGUE.players(o);
    const col = spec.cols.find((c) => c[1] === sort.k) || spec.cols.find((c) => c[1] === spec.def);
    const games = S.scope === 'career' ? 1 : Math.max(1, ...Object.values(LEAGUE.U.teams).filter((t) => t.id[0] === lg).map((t) => (S.year === LEAGUE.U.lg.year ? t.lss : (LEAGUE.U.lg.teamHist[S.year] || {})[t.id] || {}).g || 0));
    // rate columns need a qualifier (e.g. passer rating needs enough attempts), counting columns need a non-zero value
    rows = rows.filter((r) => spec.cols.some((c) => c[2](r.s) > 0) && (!col[4] || !spec.min || spec.min(r.s, games)));
    rows.sort((a, b) => (col[2](a.s) - col[2](b.s)) * sort.dir || (b.s.gp || 0) - (a.s.gp || 0));
    const meId = LEAGUE.U.lg.userId, shown = rows.slice(0, S.n);
    const head = `<tr><th>#</th><th class="l">PLAYER</th><th>POS</th><th class="l">TEAM</th><th>GP</th>${spec.cols.map((c) => `<th class="srt ${sort.k === c[1] ? 'on ' + (sort.dir < 0 ? 'dn' : 'up') : ''}" data-ls="sort" data-v="${c[1]}">${c[0]}</th>`).join('')}</tr>`;
    const body = shown.map((r, ix) => `<tr class="${r.p.id === meId ? 'me' : ''}"><td>${ix + 1}</td><td class="l"><span class="ls-pl"><b>${U.esc(r.p.fn + ' ' + r.p.ln)}</b>${r.p.id === meId ? '<em>YOU</em>' : ''}<small>#${r.p.num || '—'}</small></span></td><td>${r.p.pos}</td><td class="l"><span class="ls-tm">${this.logo(r.t)}${r.t.abbr}</span></td><td>${r.s.gp || 0}</td>${spec.cols.map((c) => `<td class="${sort.k === c[1] ? 'hl' : ''}">${this.fmt(c[2](r.s), c[3])}</td>`).join('')}</tr>`).join('');
    // spotlight: the top three for the sorted column as cards (logo, number, the stat), so the screen leads with people, not a grid
    const fmt = (c, v) => this.fmt(v, c[3]);
    const spot = sort.dir < 0 && shown.length >= 3 ? `<div class="ls-spot">${shown.slice(0, 3).map((r, i) => `<div class="ls-lead ${r.p.id === meId ? 'me' : ''}" style="--tc:${r.t.c1 || '#445'}"><i class="ls-rank">${i + 1}</i><div class="ls-llogo">${this.logo(r.t, 40)}</div><div class="ls-lwho"><b>${U.esc(r.p.fn + ' ' + r.p.ln)}</b><small>#${r.p.num || '—'} · ${r.p.pos} · ${r.t.abbr}</small></div><div class="ls-lval"><b>${fmt(col, col[2](r.s))}</b><small>${col[0]}</small></div></div>`).join('')}</div>` : '';
    return spot + `<div class="ls-tw"><table class="ls-t">${head}${body || `<tr><td colspan="20" class="dim">No players match these filters yet.</td></tr>`}</table></div>${rows.length > S.n ? `<div class="row"><button class="btn ghost" data-ls="more">Show more (${rows.length - S.n} more)</button></div>` : ''}${col[4] && spec.min ? '<p class="dim small">Rate columns list qualified players only.</p>' : ''}`;
  },
  teamTable(lg) {
    const S = this.st, spec = this.TCOLS[S.tcat], sort = this.sortOf(spec.def, spec.asc);
    const rows = LEAGUE.teams({ lg, year: S.year, conf: S.conf });
    const col = spec.cols.find((c) => c[1] === sort.k) || spec.cols[0];
    rows.sort((a, b) => (col[2](a.s) - col[2](b.s)) * sort.dir);
    const myT = LEAGUE.me() && LEAGUE.me().team;
    const head = `<tr><th>#</th><th class="l">TEAM</th>${spec.cols.map((c) => `<th class="srt ${sort.k === c[1] ? 'on ' + (sort.dir < 0 ? 'dn' : 'up') : ''}" data-ls="sort" data-v="${c[1]}">${c[0]}</th>`).join('')}</tr>`;
    const body = rows.map((r, ix) => `<tr class="${r.t.id === myT ? 'me' : ''}"><td>${ix + 1}</td><td class="l"><span class="ls-tm">${this.logo(r.t, 24)}<b>${U.esc(r.t.name)}</b></span></td>${spec.cols.map((c) => `<td class="${sort.k === c[1] ? 'hl' : ''}">${c[3] === 'wl' ? r.s.w + '-' + r.s.l + (r.s.t ? '-' + r.s.t : '') : this.fmt(c[2](r.s), c[3])}</td>`).join('')}</tr>`).join('');
    return `<div class="ls-tw"><table class="ls-t">${head}${body || '<tr><td colspan="20" class="dim">No games played yet this season.</td></tr>'}</table></div>`;
  },
  // ---------------- award races tab ----------------
  races(C) {
    if (!LEAGUE.lgOf(C)) return '<div class="card"><p class="dim">Award races start in college.</p></div>';
    if (!LEAGUE.ready(C)) { this.st.lastTab = 'races'; return this.wait(C); }
    this.st.lastTab = 'races';
    const lg = LEAGUE.lgOf(C), L = LEAGUE.U.lg, prev = (L.aw && L.aw.prev) || {}, meId = L.userId;
    const finals = L.finals.filter((f) => f.lg === lg && f.y === L.year);
    const cards = LEAGUE.awards(lg).map((a) => {
      const R = LEAGUE.race(a, 5), top = R[0] ? R[0].sc : 1, pv = prev[a.id] || [];
      const rows = R.map((r, ix) => {
        const was = pv.indexOf(r.p.id), mv = was < 0 ? (L.week > 1 ? 'new' : '') : was - ix;
        const arrow = mv === 'new' ? '<span class="mv new">NEW</span>' : mv > 0 ? `<span class="mv up">▲${mv}</span>` : mv < 0 ? `<span class="mv dn">▼${-mv}</span>` : '<span class="mv eq">–</span>';
        const stat = a.coach ? `${r.t.lss.w}-${r.t.lss.l} · expected ${Math.round(r.extra.e * r.t.lss.g)}-${r.t.lss.g - Math.round(r.extra.e * r.t.lss.g)}` : LEAGUE.line(r.p, r.s);
        return `<div class="rc-row ${r.p.id === meId ? 'me' : ''}"><div class="rc-rk">${ix + 1}</div>${arrow}<div class="rc-logo">${this.logo(r.t, 28)}</div>
          <div class="rc-who"><b>${U.esc(r.p.fn + ' ' + r.p.ln)}${r.p.id === meId ? ' <em>YOU</em>' : ''}</b><small>${r.p.pos} · ${r.t.abbr}${r.p.coach ? '' : ' · OVR ' + r.p.ovr} · prev ${was < 0 ? '—' : '#' + (was + 1)}</small><span>${U.esc(stat)}</span></div>
          <div class="rc-bar"><i style="width:${Math.max(6, Math.round(r.sc / top * 100))}%;background:${r.t.c1 || '#888'}"></i></div></div>`;
      }).join('');
      const fin = finals.find((f) => f.id === a.id);
      return `<div class="rc-card"><h4>${U.esc(a.n)}</h4><div class="dim small">${U.esc(a.why)}</div>${fin ? `<div class="rc-win">🏆 ${U.esc(fin.name)} · ${fin.team}</div>` : ''}${rows || `<div class="dim small">${a.id === 'cpoy' ? 'No eligible candidates: Comeback needs a down or injury-shortened previous season in this league.' : 'No qualifying candidates yet.'}</div>`}</div>`;
    }).join('');
    return `<div class="lstats"><div class="card"><h4>${lg === 'N' ? 'NFL AWARD RACES' : 'COLLEGE FOOTBALL AWARD RACES'} · ${L.year}</h4><p class="dim">After week ${L.week || 0}. Rankings come from season statistics, team results and availability, using the same database as League Stats. ▲/▼ is movement since the previous week.${finals.length ? ' Final winners are marked 🏆.' : ''}</p></div><div class="rc-grid">${cards}</div></div>`;
  },
  // ---------------- interaction ----------------
  set(k, v) { const S = this.st; S[k] = k === 'year' ? +v : v; if (k === 'cat' || k === 'tcat' || k === 'view' || k === 'lg') S.sort = null; if (k === 'conf') S.team = ''; if (k === 'year' && S.year !== LEAGUE.U.lg.year) S.scope = 'season'; S.n = 50; this.redraw(); },
  click(b) {
    const S = this.st, k = b.dataset.ls, v = b.dataset.v;
    if (k === 'sort') { if (S.sort && S.sort.k === v) S.sort.dir *= -1; else { const spec = S.view === 'teams' ? this.TCOLS[S.tcat] : this.COLS[S.cat]; const c = spec.cols.find((x) => x[1] === v); S.sort = { k: v, dir: c && c[4] === -1 ? 1 : -1, valid: true }; } }
    else if (k === 'more') S.n += 50;
    else { S[k] = v; if (k === 'cat' || k === 'tcat' || k === 'view' || k === 'lg') { S.sort = null; S.n = 50; } if (k === 'lg') { S.conf = ''; S.team = ''; S.pos = ''; } }
    this.redraw();
  },
  redraw() { const el = document.getElementById('hubBody'); if (el) el.innerHTML = this.html(CAREER.C); },
};
CAREER.tab_league = function () { return LSTATS.html(this.C); };
CAREER.tab_races = function () { return LSTATS.races(this.C); };
