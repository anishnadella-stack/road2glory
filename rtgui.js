'use strict';
// =====================================================================================================================
//  RTGUI (v35) — the Road to Glory career interface: one design system and one set of screens shared by the high
//  school, college and NFL stages. Every number on these screens comes from the career save (C) or the match (M);
//  when the game doesn't track something, the screen leaves it out rather than inventing it.
//    · level adapter  L(C)           what differs between HS / college / NFL (team, depth, schedule, plan, actions)
//    · weekly plan    FX.*           the plan's effects — the same functions processWeek applies, so previews are exact
//    · tracking       track/snap     a small week-by-week history (OVR, trust, energy, depth) kept in C.track
//    · objectives     objectives/... per-game goals with a real reward (skill points, coach trust), shown in game
//    · screens        header, nav, home, agenda, profile, depthTrust, season, career, pregame, post, hud
// =====================================================================================================================
const RTGUI = {
  // ---------------------------------------------------------------- primitives
  esc(s) { return U.esc(s == null ? '' : String(s)); },
  card(title, body, o = {}) { return `<section class="rc ${o.cls || ''}"${o.style ? ` style="${o.style}"` : ''}>${title ? `<header class="rc-h"><h4>${title}</h4>${o.act || ''}</header>` : ''}<div class="rc-b">${body}</div></section>`; },
  chip(label, val, o = {}) { return `<div class="rchip ${o.cls || ''}"${o.title ? ` title="${this.esc(o.title)}"` : ''}><small>${label}</small><b>${val}</b>${o.sub ? `<em>${o.sub}</em>` : ''}</div>`; },
  bar(v, max, o = {}) { const p = U.clamp((v / (max || 100)) * 100, 0, 100); return `<div class="rbar ${o.cls || ''}"><i style="width:${p.toFixed(1)}%"></i>${o.mark != null ? `<u style="left:${U.clamp(o.mark / (max || 100) * 100, 0, 100)}%"></u>` : ''}</div>`; },
  delta(d, o = {}) { if (d == null || isNaN(d)) return ''; const r = o.dp != null ? (+d).toFixed(o.dp) : Math.round(d); if (+r === 0) return `<span class="rd z">±0</span>`; const good = o.invert ? d < 0 : d > 0; return `<span class="rd ${good ? 'pos' : 'neg'}">${d > 0 ? '+' : ''}${r}${o.unit || ''}</span>`; },
  tag(t, k) { return `<span class="rtag ${k || ''}">${this.esc(t)}</span>`; },
  meter(name, v, max, o = {}) { return `<div class="rmeter"><span>${name}</span>${this.bar(v, max, o)}<b>${o.txt != null ? o.txt : Math.round(v)}</b></div>`; },
  spark(vals, o = {}) {
    const v = vals.filter((x) => x != null && !isNaN(x)); if (v.length < 2) return '';
    const W = o.w || 160, H = o.h || 34, lo = o.min != null ? o.min : Math.min(...v) - 1, hi = o.max != null ? o.max : Math.max(...v) + 1;
    const pts = v.map((x, i) => `${(i / (v.length - 1) * W).toFixed(1)},${(H - 2 - (x - lo) / Math.max(1e-6, hi - lo) * (H - 4)).toFixed(1)}`).join(' ');
    return `<svg class="rspark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="none"><polyline points="${pts}"/></svg>`;
  },
  ap(P) { return P.ap != null ? P.ap : (P.ap = APPEAR.seedFor(P.first, P.last)); },
  money(v) { v = v || 0; return v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 1000 ? '$' + Math.round(v / 1000) + 'K' : '$' + Math.round(v); },
  dataRow(k, v) { return `<div class="rrow"><span>${k}</span><b>${v}</b></div>`; },

  // ---------------------------------------------------------------- level adapter
  L(C) {
    const lvl = C.level === 'nfl' ? 'nfl' : C.level === 'college' ? 'college' : 'hs', s = C.season || { schedule: [], w: 0, l: 0, gi: 0 };
    const A = { lvl, C, s };
    if (lvl === 'hs') {
      Object.assign(A, { mod: CAREER, team: { abbr: 'CBC', name: CBC.name, mascot: 'Cadets', c1: CBC.c1, c2: CBC.c2, lg: 'hs' },
        cls: HSDEPTH.clsName(C), depthTxt: HSDEPTH.label(C), role: HSDEPTH.role(C), rankNo: C.hs ? C.hs.rank : 1,
        acts: { play: 'play', resume: 'resume', sim: 'sim' }, planMax: 20, year: HSDEPTH.year(C),
        rows: [['train', 'Practice', 'Skill points', '🏈'], ['film', 'Film study', 'Awareness next game · coach trust', '🎞'], ['study', 'Academics', 'GPA', '📚'], ['recruit', 'Recruiting', 'College interest · brand', '📞'], ['rest', 'Recovery', 'Energy → in-game stamina', '🛌']] });
    } else if (lvl === 'college') {
      const me = COLLEGE.team(C);
      Object.assign(A, { mod: COLLEGE, team: { abbr: me.abbr, name: me.name, mascot: me.mascot, c1: me.c1, c2: me.c2, lg: 'college', conf: me.conf },
        cls: COLLEGE.yearName(C), depthTxt: DEPTH.label(C, C.col.rank || (C.col.depth === 'Starter' ? 1 : C.col.depth === 'Backup' ? 2 : 3)) + ' · ' + C.col.depth, role: C.col.depth === 'Starter' ? 'starter' : 'backup', rankNo: C.col.rank || 1, gap: C.col.gap,
        acts: { play: 'cplay', resume: 'cresume', sim: 'csim' }, planMax: 24, year: C.calYear, poll: COLLEGE.rank(C, me.abbr),
        rows: [['train', 'Training', 'Skill points', '🏋'], ['film', 'Film study', 'Awareness next game · coach trust', '🎞'], ['study', 'Academics', 'GPA · eligibility', '📚'], ['brand', 'NIL & brand', 'Brand → NIL income', '📸'], ['team', 'Team & coaches', 'Chemistry · coach trust', '🤝'], ['rest', 'Recovery', 'Energy → in-game stamina', '🛌']] });
    } else {
      const T = NFL.team(C);
      Object.assign(A, { mod: NFL, team: { abbr: T.abbr, name: T.city + ' ' + T.name, mascot: T.name, c1: T.c1, c2: T.c2, lg: 'nfl', conf: T.conf, div: T.div },
        cls: 'Age ' + C.pro.age + ' · ' + (C.pro.exp ? 'Year ' + (C.pro.exp + 1) : 'Rookie'), depthTxt: C.pro.depth === 'Practice Squad' ? 'Practice squad' : DEPTH.label(C, C.pro.rank || (C.pro.depth === 'Starter' ? 1 : 2)) + ' · ' + C.pro.depth,
        role: C.pro.injury ? 'out' : C.pro.depth === 'Starter' ? 'starter' : C.pro.depth === 'Practice Squad' ? 'out' : 'backup', rankNo: C.pro.rank || 1, gap: C.pro.gap,
        acts: { play: 'nplay', resume: 'nresume', sim: 'nsim', bye: 'nbye' }, planMax: 30, year: s.year,
        rows: [['train', 'Training', 'Skill points', '🏋'], ['film', 'Film study', 'Awareness next game · coach trust', '🎞'], ['rest', 'Recovery', 'Energy · injury risk', '🛌'], ['brand', 'Endorsements', 'Brand → endorsement income', '📸'], ['team', 'Team & coaches', 'Chemistry · coach trust', '🤝'], ['family', 'Family & life', 'Energy', '🏡']] });
    }
    A.games = (s.schedule || []).map((g, i) => this.game(A, g, i));
    A.next = !s.over ? A.games[s.gi] || null : null;
    A.inProg = !!(C.currentMatch && C.currentMatch.gi === s.gi && (C.currentMatch.level || 'hs') === (lvl === 'hs' ? 'hs' : lvl));
    return A;
  },
  // one schedule entry, normalised: opponent, venue, result, and why the game matters (only from real schedule data)
  game(A, g, i) {
    const C = A.C, me = A.team, o = { i, label: g.label, home: !!g.home, res: g.res || null, bye: false, tags: [], cur: i === A.s.gi && !A.s.over, play: g.play !== false };
    if (A.lvl === 'hs') { const O = HS_OPPS[g.o] || {}; o.opp = { abbr: O.abbr, name: O.name + ' ' + (O.mascot || ''), short: O.name, c1: O.c1, r: O.r }; if (g.rival) o.tags.push(['RIVALRY', 'hot']); if (g.t === 'po') o.tags.push([g.final ? 'STATE FINAL' : 'PLAYOFFS', 'gold']); if (g.senior) o.tags.push(['SENIOR NIGHT', '']); }
    else if (A.lvl === 'college') {
      const O = COLLEGE_BY[g.o] || {}, rk = COLLEGE.rank(C, g.o); o.opp = { abbr: O.abbr, name: O.name + ' ' + (O.mascot || ''), short: O.name, c1: O.c1, r: COLLEGE.tr(C, g.o) ? COLLEGE.tr(C, g.o).r : null, rk };
      if (typeof isRival === 'function' && isRival(me.abbr, g.o)) o.tags.push(['RIVALRY', 'hot']); if (g.conf) o.tags.push([(CONF_NAMES[me.conf] || 'Conference').toUpperCase(), '']);
      if (g.t && g.t !== 'reg') o.tags.push([g.t === 'cg' ? 'CONF TITLE' : 'POSTSEASON', 'gold']); if (rk) o.tags.push(['#' + rk + ' OPPONENT', 'gold']);
    } else {
      if (g.t === 'bye' || !g.o) { o.bye = true; o.opp = null; return o; }
      const O = NFL_BY[g.o] || {}; o.opp = { abbr: O.abbr, name: O.city + ' ' + O.name, short: O.name, c1: O.c1, r: C.nfl && C.nfl.teams[g.o] ? C.nfl.teams[g.o].r : null };
      if (O.conf === me.conf && O.div === me.div) o.tags.push(['DIVISION', 'hot']); if (g.prime) o.tags.push([String(g.prime).toUpperCase(), 'gold']); if (g.t === 'po') o.tags.push(['PLAYOFFS', 'gold']); if (g.neutral) o.tags.push(['NEUTRAL SITE', '']);
    }
    return o;
  },
  usRating(A) { const C = A.C; return A.lvl === 'hs' ? CBC.rating : A.lvl === 'college' ? COLLEGE.tr(C, A.team.abbr).r : C.nfl.teams[A.team.abbr].r; },

  // ---------------------------------------------------------------- weekly plan effects (exact: processWeek applies these)
  FX: {
    hs(C, p) {
      const f = { sp: Math.round(p.train * 0.38 + p.film * 0.12), energy: -p.train * 1.4 - 10 + p.rest * 5 + 12, gpa: (p.study - 4) * 0.025, brand: p.recruit * 0.6, film: Math.round(p.film * 0.8), trust: 0, filmPen: 0, filmMsg: '' };
      if (p.film === 0) { f.filmPen = 4; f.filmMsg = '<b>Film:</b> you skipped film all week and Coach noticed. Coach Trust −4'; } else if (p.film === 1) { f.filmPen = 1.5; f.filmMsg = 'Coach wants to see you in the film room more. Coach Trust −1.5'; }
      f.notes = [p.recruit ? `Recruiting calls: +${(p.recruit * 0.35).toFixed(1)} interest/week at your top 8 schools` : 'No recruiting hours: interest only moves on your tape'];
      return f;
    },
    college(C, p) {
      const f = { sp: Math.round(p.train * 0.3 + p.film * 0.1), energy: -p.train * 1.3 - 10 + p.rest * 5 + 12, gpa: (p.study - 5) * 0.025, brand: p.brand * 0.7 - 1.2, chem: (p.team - 3) * 1.2, trust: p.team * 0.25, film: Math.round(p.film * 0.8), filmPen: 0, filmMsg: '', gradeBase: 66, noGame: 0.8 };
      if (p.film === 0) { f.filmPen = 5; f.filmMsg = '<b>Film:</b> you never showed up to the film room. Coach Trust −5'; } else if (p.film <= 1) { f.filmPen = 2; f.filmMsg = 'Your position coach wants more film hours. Coach Trust −2'; }
      f.notes = []; return f;
    },
    nfl(C, p, bye) {
      const pr = C.pro, perks = pr.perks || {};
      const f = { sp: Math.round(p.train * 0.28 + p.film * 0.08) + (perks.gym ? 1 : 0) + (perks.analytics ? 1 : 0), energy: -p.train * 1.1 - 9 + p.rest * 3.5 + p.family * 2.5 + (bye ? 14 : 8), jet: perks.jet ? 5 : 0,
        brand: Math.max(p.brand * 0.6 - 1.4, typeof STAFF !== 'undefined' && STAFF.fx(C, 'brandFloor') ? -1 : -99), chem: (p.team - 3) * 1.1, trust: p.team * 0.22, film: Math.round(p.film * 0.8), filmPen: 0, filmMsg: '', gradeBase: 66, noGame: 0.6, gpa: 0 };
      if (p.film === 0) { f.filmPen = 6; f.filmMsg = '<b>Film:</b> you skipped the film room all week. Your position coach noticed. Coach Trust −6'; } else if (p.film <= 2) { f.filmPen = 2; f.filmMsg = 'Your coaches want more film hours from you. Coach Trust −2'; }
      f.notes = []; return f;
    },
  },
  fx(C, p, bye) { return C.level === 'nfl' ? this.FX.nfl(C, p, bye) : C.level === 'college' ? this.FX.college(C, p) : this.FX.hs(C, p); },

  // ---------------------------------------------------------------- tracking (week-by-week history in the save; optional field)
  snap(C, full) {
    const L = C.life || {}, A = C.level === 'nfl' ? C.pro : C.level === 'college' ? C.col : C.hs;
    if (full) return Object.assign(this.snap(C), { rat: Object.assign({}, C.player.ratings), news: new Set(C.news || []), inj: C.level === 'nfl' ? C.pro.injury || 0 : C.level === 'college' ? C.col.injured || 0 : 0 });   // postgame: ratings + news to diff (not stored)
    return { ovr: CAREER.ovr(C), tr: Math.round(L.coachTrust || 0), en: Math.round(L.energy || 0), sp: C.player.sp, gpa: L.gpa, br: Math.round(L.brand || 0), ch: Math.round(CAREER.chemOf(C)),
      d: C.level === 'nfl' ? C.pro.depth : C.level === 'college' ? C.col.depth : (C.hs ? DEPTH.label(C, C.hs.rank) : ''), rk: A && A.rank != null ? A.rank : null };
  },
  track(C, label) {
    C.track = C.track || []; const S = this.snap(C), y = C.level === 'nfl' ? C.season.year : C.level === 'college' ? C.calYear : HSDEPTH.year(C);
    C.track.push(Object.assign({ l: label || '', y, lv: C.level || 'hs' }, S)); if (C.track.length > 90) C.track.splice(0, C.track.length - 90);
  },
  // trust history: recent changes with their reasons (stored when they happen; reasons only from the code that changed it)
  trustLog(C, d, why) { if (!d || Math.abs(d) < 0.05) return; C.trustLog = C.trustLog || []; C.trustLog.push({ d: Math.round(d * 10) / 10, why, w: C.season ? C.season.gi : 0, y: C.level === 'nfl' ? C.season.year : C.calYear || 0 }); if (C.trustLog.length > 30) C.trustLog.shift(); },

  // ---------------------------------------------------------------- per-game objectives (real stats, real reward)
  OBJ: {
    QB: [['comp%', 'Complete 60% of your passes (6+ attempts)', (s) => s.passAtt ? s.comp / s.passAtt * 100 : 0, 60, '%', (s) => s.passAtt >= 6], ['passYds', 'Throw for {n} yards', (s) => s.passYds || 0, [140, 200, 220]], ['passTD', 'Throw {n} touchdowns', (s) => s.passTD || 0, [2, 2, 2]], ['noint', 'No interceptions', (s) => s.passAtt >= 6 && !s.int ? 1 : 0, 1, 'flag']],
    HB: [['rushYds', 'Run for {n} yards', (s) => s.rushYds || 0, [80, 90, 80]], ['rushTD', 'Score a rushing touchdown', (s) => s.rushTD || 0, 1], ['nofum', 'No fumbles', (s) => s.rushAtt >= 5 && !s.fumbles ? 1 : 0, 1, 'flag'], ['touches', '{n} touches', (s) => (s.rushAtt || 0) + (s.rec || 0), [15, 16, 16]]],
    WR: [['rec', 'Catch {n} passes', (s) => s.rec || 0, [4, 5, 5]], ['recYds', '{n} receiving yards', (s) => s.recYds || 0, [60, 70, 70]], ['recTD', 'Catch a touchdown', (s) => s.recTD || 0, 1], ['nodrop', 'No drops', (s) => s.targets && !s.drops ? 1 : 0, 1, 'flag']],
    DE: [['sacks', 'Record a sack', (s) => s.sacks || 0, 1], ['tackles', 'Make {n} tackles', (s) => s.tackles || 0, [4, 4, 4]], ['tfl', 'A tackle for loss', (s) => s.tfl || 0, 1]],
    LB: [['tackles', 'Make {n} tackles', (s) => s.tackles || 0, [6, 7, 7]], ['tfl', 'A tackle for loss', (s) => s.tfl || 0, 1], ['pd', 'Break up a pass', (s) => (s.pd || 0) + (s.ints || 0), 1]],
    CB: [['pd', 'Break up a pass', (s) => (s.pd || 0) + (s.ints || 0), 1], ['tackles', 'Make {n} tackles', (s) => s.tackles || 0, [3, 4, 4]], ['ints', 'Intercept a pass', (s) => s.ints || 0, 1]],
    K: [['fg', 'Make every field goal', (s) => s.fgAtt && s.fgMade === s.fgAtt ? 1 : 0, 1, 'flag'], ['xp', 'Make every extra point', (s) => s.xpAtt && s.xpMade === s.xpAtt ? 1 : 0, 1, 'flag'], ['long', 'Hit one from 40+', (s) => s.fgLong || 0, 40]],
  },
  objectives(C) {
    const L = this.OBJ[C.player.pos] || this.OBJ.WR, li = C.level === 'nfl' ? 2 : C.level === 'college' ? 1 : 0, A = this.L(C), backup = A.role !== 'starter';
    return L.slice(0, 3).map(([id, t, , tgt, kind]) => { let n = Array.isArray(tgt) ? tgt[li] : tgt; if (backup && kind !== 'flag' && kind !== '%' && n > 1) n = Math.max(1, Math.round(n * 0.5)); return { id, t: t.replace('{n}', n), n, kind: kind || '' }; });
  },
  objVal(C, o, st) { const L = this.OBJ[C.player.pos] || this.OBJ.WR, d = L.find((x) => x[0] === o.id); if (!d) return 0; const s = Object.assign({ passAtt: 0, comp: 0 }, st || {}); return d[2](s) || 0; },
  objDone(C, o, st) { const L = this.OBJ[C.player.pos] || this.OBJ.WR, d = L.find((x) => x[0] === o.id), s = Object.assign({ passAtt: 0, comp: 0 }, st || {}); return this.objVal(C, o, st) >= o.n && (!d || !d[5] || d[5](s)); },
  // postgame: score the objectives once; a live game earns +1 SP per objective met and +2 coach trust for all of them
  objEval(C, M) {
    if (!M.obj || !M.obj.length) return null; const st = M.stats || {}, res = M.obj.map((o) => ({ t: o.t, done: this.objDone(C, o, st), v: this.objVal(C, o, st), n: o.n, kind: o.kind }));
    const met = res.filter((r) => r.done).length, live = !!M.liveSnaps; let sp = 0, trust = 0;
    if (live && !M.objPaid) { M.objPaid = true; sp = met; trust = met === res.length ? 2 : 0; C.player.sp += sp; if (trust) { C.life.coachTrust = U.clamp(C.life.coachTrust + trust, 0, 100); this.trustLog(C, trust, 'Met every game objective'); } }
    return { res, met, sp, trust, live };
  },
  objFmt(o, v) { if (o.kind === 'flag') return v >= 1 ? '✓' : '—'; if (o.kind === '%') return Math.round(v) + '%'; return Math.round(v) + '/' + o.n; },

  // ---------------------------------------------------------------- navigation: grouped sections, sub-tabs inside each
  GROUPS: [['home', 'Home', ['home']], ['me', 'My Player', ['player', 'stats']], ['team', 'Team', ['depth', 'team', 'mates', 'staff']], ['week', 'This Week', ['plan', 'nil', 'money', 'shop']], ['season', 'Season', ['season', 'sched', 'league', 'races']], ['career', 'Career', ['career', 'recruit', 'awards', 'legacy']], ['settings', 'Settings', ['save']]],   // v45: Settings is its own section
  nav(tabs, cur) {
    const have = new Map(tabs.map(([k, n]) => [k, n])), grp = this.GROUPS.map(([g, n, ks]) => [g, n, ks.filter((k) => have.has(k))]).filter((x) => x[2].length);
    const mine = grp.find((x) => x[2].includes(cur)) || grp[0];
    const IC = { home: '⌂', me: '◉', team: '◆', week: '▤', season: '▦', career: '★', settings: '⚙' };   // v38: icons for the phone's bottom bar
    const top = grp.map(([g, n, ks]) => `<button class="${g === mine[0] ? 'on' : ''}" data-tab="${ks[0]}"><i class="rn-i">${IC[g] || '•'}</i>${n}</button>`).join('');
    const sub = mine[2].length > 1 ? `<nav class="rsub">${mine[2].map((k) => `<button class="${k === cur ? 'on' : ''}" data-tab="${k}">${this.esc(have.get(k))}</button>`).join('')}</nav>` : '';
    return `<nav class="rnav">${top}</nav>${sub}`;
  },
  // ---------------------------------------------------------------- identity header (all levels)
  header(C, extra) {
    const A = this.L(C), P = C.player, T = A.team, tr = C.track || [], prev = tr.length > 1 ? tr[tr.length - 2] : null, ovr = CAREER.ovr(C);
    const port = APPEAR.player(this.ap(P), { c1: T.c1, c2: T.c2, num: P.num, w: P.weight, hin: APPEAR.hinOf(P.height), pos: P.pos, name: P.last, size: 84 });
    return `<header class="rhead" style="--tc:${T.c1};--tc2:${T.c2}">
      <div class="rh-port">${port}</div>
      <div class="rh-id"><div class="rh-name"><span class="rh-logo">${BRANDING.logo(Object.assign({ lg: T.lg }, T), 34)}</span><span>${this.esc(P.first)} <b>${this.esc(P.last)}</b></span><i>#${P.num}</i></div>
        <div class="rh-sub">${P.pos} · ${this.esc(CAREER.arch(C).name)} · ${this.esc(A.cls)} · ${this.esc(T.name)}${A.poll ? ' (#' + A.poll + ')' : ''} · ${A.year} season</div></div>
      <div class="rh-chips">${this.chip('OVR', ovr, { cls: 'big', sub: prev && prev.ovr !== ovr ? this.delta(ovr - prev.ovr) : '' })}${this.chip('DEPTH', this.esc(A.depthTxt.split(' · ')[0]), { title: A.depthTxt })}${this.chip('TRUST', Math.round(C.life.coachTrust))}${this.chip('RECORD', A.s.w + '-' + A.s.l)}${extra || ''}</div>
    </header>`;
  },
  // the hub frame every level uses
  frame(C, tabs, cur, body, extraChips) {
    const wb = typeof WEEK !== 'undefined' ? WEEK.bar(C) : '';   // v41: week progress + next step on every career screen
    return `<div class="hub rtg">${this.header(C, extraChips)}${this.nav(tabs, cur)}${wb}<main id="hubBody" class="rbody">${body}</main></div>`;
  },

  // ---------------------------------------------------------------- HOME: the career dashboard
  home(C, extras, hero) {
    const A = this.L(C), P = C.player, T = A.team, ovr = CAREER.ovr(C);
    const model = APPEAR.player(this.ap(P), { c1: T.c1, c2: T.c2, num: P.num, w: P.weight, hin: APPEAR.hinOf(P.height), pos: P.pos, name: P.last, size: 210, full: true });
    const dev = this.devSummary(C);
    const player = `<div class="rplayer" style="--tc:${T.c1};--tc2:${T.c2}"><div class="rp-model">${model}</div>
      <div class="rp-info"><div class="rp-ovr"><b>${ovr}</b><small>OVR</small></div><div class="rp-arch">${this.esc(CAREER.arch(C).name)}</div>
        <div class="rp-sp"><b>${P.sp}</b> skill points${dev.cheapest ? `<small>next upgrade ${dev.cheapest.c} SP (${this.esc(ATTR_NAMES[dev.cheapest.k])})</small>` : ''}</div>
        ${dev.abil ? `<div class="rp-abil">${this.esc(dev.abil.name)}<small>${dev.abilOk ? 'ready to unlock' : `needs ${dev.req} OVR · ${dev.cost} SP`}</small></div>` : ''}
        <button class="btn sm" data-tab="player">Profile &amp; upgrades</button></div></div>`;
    return `<div class="rdash">
      <div class="rd-hero">${typeof WEEK !== 'undefined' ? WEEK.hub(C, A, hero) : hero || this.nextGameCard(C, A)}</div>
      <div class="rd-player">${this.card('MY PLAYER', player, { cls: 'flush' })}</div>
      <div class="rd-week">${this.weekCard(C, A)}</div>
      <div class="rd-trust">${this.trustCard(C, A, true)}</div>
      <div class="rd-up">${this.upcomingCard(C, A)}</div>
      ${extras ? `<div class="rd-extra">${extras}</div>` : ''}
    </div>`;
  },
  nextGameCard(C, A) {
    const s = A.s, g = A.next, T = A.team;
    if (!g) return this.card('SEASON COMPLETE', `<p class="rlead">${s.champion ? 'Champions.' : 'Final record ' + s.w + '-' + s.l + '.'}</p>`);
    if (g.bye) return this.card(this.esc(g.label), `<h3 class="rbig">BYE WEEK</h3><p class="dim">No game. Your weekly plan still applies, with extra recovery.</p><div class="row"><button class="btn big" data-act="${A.acts.bye}">ADVANCE THROUGH THE BYE</button><button class="btn ghost" data-tab="plan">Plan the week</button></div>`, { cls: 'hero' });
    const ur = this.usRating(A), o = g.opp, roleTxt = { starter: 'You start this game', backup: 'Backup: rotation snaps + garbage time', out: 'You are not available for this game', 'redshirt-out': 'Redshirt: your 4 games are used' }[A.lvl === 'college' ? COLLEGE.gameCtx(C, s.gi).role : A.role] || '';
    const cm = C.currentMatch, btns = A.inProg ? `<button class="btn big" data-act="${A.acts.resume}">RESUME GAME<small>${cm.score.us}-${cm.score.them} · Q${Math.min(4, cm.q)}</small></button>`
      : g.play === false ? `<button class="btn big" data-act="${A.acts.sim}">SIM WEEK<small>Not one of your games</small></button><button class="btn ghost" data-act="${A.acts.play}">Play anyway</button>`
        : `<button class="btn big" data-act="${A.acts.play}">PLAY GAME</button><button class="btn ghost" data-act="${A.acts.sim}">Sim game</button>`;
    const drill = C.week && C.week.drill ? '' : `<button class="btn ghost" data-act="drill">Extra reps</button>`;
    return `<section class="rc hero rgame" style="--tc:${T.c1};--oc:${o.c1}"><header class="rc-h"><h4>${this.esc(g.label)}${g.home ? ' · HOME' : ' · AWAY'}</h4><div class="rtags">${g.tags.map(([t, k]) => this.tag(t, k)).join('')}</div></header>
      <div class="rc-b">${this.band({ left: Object.assign(this.teamOf(C, T.abbr, 'us'), { home: g.home }), right: Object.assign(this.teamOf(C, o.abbr, 'them'), { home: !g.home }), center: g.home ? 'VS' : '@', sub: '', small: true })}
      <div class="rgame-meta"><span>${this.esc(roleTxt)}</span>${ur != null && o.r != null ? `<span>Team rating ${ur} vs ${o.r} ${this.delta(ur - o.r)}</span>` : ''}</div>
      ${g.play !== false && !A.inProg ? `<div class="rgame-obj"><small>OBJECTIVES</small>${this.objectives(C).map((x) => `<span>◇ ${this.esc(x.t)}</span>`).join('')}</div>` : ''}
      <div class="row">${btns}${drill}</div></div></section>`;
  },
  weekCard(C, A) {
    const p = C.plan, used = Object.values(p).reduce((a, b) => a + b, 0), f = this.fx(C, p), L = C.life;
    const stam = Math.round(U.clamp((L.energy || 80) / 100, 0.55, 1) * 100), en2 = U.clamp(L.energy + f.energy + (f.jet || 0), 15, 100);
    const status = []; if (A.lvl === 'college' && C.col.injured > 0) status.push(['Injured · ' + C.col.injured + ' wk', 'hot']); if (A.lvl === 'nfl' && C.pro.injury) status.push(['Injured · ' + C.pro.injury + ' wk', 'hot']);
    if (A.lvl === 'college' && C.col.inelig) status.push(['Academically ineligible', 'hot']); if (L.energy < 35) status.push(['Worn down', 'hot']); if (A.lvl !== 'nfl' && L.gpa < 2.3) status.push(['GPA warning', 'hot']);
    return this.card('THIS WEEK', `<div class="rweek"><div class="rw-hours"><b>${used}</b><small>/ ${A.planMax} hrs planned</small>${this.bar(used, A.planMax)}</div>
      <div class="rw-alloc">${A.rows.filter(([k]) => p[k]).map(([k, n, , i]) => `<span>${i} ${n} <b>${p[k]}</b></span>`).join('')}</div></div>
      ${this.meter('Energy', L.energy, 100, { txt: Math.round(L.energy) + ' → ' + Math.round(en2) })}
      <div class="rrow"><span>Game-day stamina</span><b>${stam}%</b></div>
      <div class="rrow"><span>Plan this week</span><b>+${f.sp} SP${f.filmPen ? ` · <em class="dn">trust −${f.filmPen}</em>` : ''}</b></div>
      ${status.length ? `<div class="rtags">${status.map(([t, k]) => this.tag(t, k)).join('')}</div>` : ''}
      <div class="row"><button class="btn sm" data-tab="plan">Plan the week</button>${A.lvl === 'college' ? '<button class="btn sm ghost" data-tab="nil">NIL &amp; money</button>' : ''}</div>`);
  },
  trustTier(v) { return v >= 80 ? ["Coach's guy", 'gold'] : v >= 62 ? ['Trusted', 'up'] : v >= 45 ? ['Earning it', ''] : v >= 30 ? ['On notice', 'hot'] : ['In the doghouse', 'hot']; },
  trustCard(C, A, compact) {
    const v = Math.round(C.life.coachTrust), [tier, tk] = this.trustTier(v), tr = (C.track || []).filter((t) => t.lv === (C.level || 'hs')).slice(-12).map((t) => t.tr), log = (C.trustLog || []).slice(-4).reverse();
    const where = A.lvl === 'hs' ? 'Game grades above 62 raise it (grade − 62) ÷ 6 per game; skipping film lowers it.' : `It counts toward your depth-chart rating (${A.lvl === 'college' ? '0.12' : '0.10'} per point above or below 50) and position battles. Game grades above 66 raise it; team hours add ${A.lvl === 'college' ? '0.25' : '0.22'}/hr.`;
    const body = `<div class="rtrust"><div class="rt-v"><b>${v}</b><span class="rtag ${tk}">${tier}</span></div>${this.spark(tr, { min: 0, max: 100, w: 150, h: 34 })}</div>${this.bar(v, 100, { mark: 50 })}
      ${log.length ? `<div class="rlog">${log.map((x) => `<div>${this.delta(x.d, { dp: 1 })}<span>${this.esc(x.why)}</span></div>`).join('')}</div>` : '<p class="dim small">Changes appear here as they happen.</p>'}
      ${compact ? `<button class="btn sm ghost" data-tab="depth">Depth chart &amp; trust</button>` : `<p class="dim small">${where}</p>`}`;
    return this.card('COACH TRUST', body);
  },
  upcomingCard(C, A) {
    const up = A.games.filter((g) => g.i > A.s.gi).slice(0, 4), done = A.games.filter((g) => g.res && !g.res.bye).slice(-3);
    const row = (g) => g.bye ? `<div class="rsg"><span>${this.esc(g.label)}</span><b>BYE</b><span></span></div>` : `<div class="rsg ${g.res ? (g.res.w ? 'w' : 'l') : ''}"><span>${this.esc(g.label)}</span><b>${g.home ? 'vs' : '@'} ${this.esc(g.opp.short)}</b><span>${g.res ? `${g.res.w ? 'W' : 'L'} ${g.res.us}-${g.res.them}` : g.tags.slice(0, 1).map(([t, k]) => this.tag(t, k)).join('')}</span></div>`;
    return this.card('SCHEDULE', `${done.length ? `<div class="rsched past">${done.map(row).join('')}</div>` : ''}<div class="rsched">${up.map(row).join('') || '<div class="dim">No more games scheduled.</div>'}</div>`, { act: `<button class="btn sm ghost" data-tab="season">Season</button>` });
  },
  devSummary(C) {
    const P = C.player, keys = this.attrKeys(C), ups = keys.filter((k) => !LIFT_K.includes(k) && P.ratings[k] < 99).map((k) => ({ k, c: CAREER.upCost(P.ratings[k], k) })).sort((a, b) => a.c - b.c);
    const abil = CAREER.abilList(C).find((a) => !(P.abilities || []).includes(a.name)), cost = CAREER.abilCost(C), req = CAREER.abilReq(C);
    return { cheapest: ups[0], abil, cost, req, abilOk: abil && P.sp >= cost && CAREER.ovr(C) >= req };
  },

  // ---------------------------------------------------------------- THIS WEEK: the weekly agenda
  agenda(C) {
    if (typeof WEEK !== 'undefined') return WEEK.agenda(C);   // v41: the week planner (the v35 screen below stays as a fallback)
    const A = this.L(C), p = C.plan, used = Object.values(p).reduce((a, b) => a + b, 0), f = this.fx(C, p), L = C.life;
    const en2 = U.clamp(L.energy + f.energy + (f.jet || 0), 15, 100), stam = (e) => Math.round(U.clamp(e / 100, 0.55, 1) * 100);
    const eff = (k) => {   // what one row does this week, from the same formulas processWeek uses
      const v = p[k] || 0;
      if (k === 'train') return `+${A.lvl === 'hs' ? (v * 0.38).toFixed(1) : A.lvl === 'college' ? (v * 0.3).toFixed(1) : (v * 0.28).toFixed(1)} SP · energy −${(v * (A.lvl === 'hs' ? 1.4 : A.lvl === 'college' ? 1.3 : 1.1)).toFixed(1)}`;
      if (k === 'film') return `+${f.film} AWR next game${f.filmPen ? ` · <em class="dn">trust −${f.filmPen}</em>` : ''}`;
      if (k === 'study') return `GPA ${this.delta(f.gpa, { dp: 3 })}`;
      if (k === 'rest') return `energy +${(v * (A.lvl === 'nfl' ? 3.5 : 5)).toFixed(1)}`;
      if (k === 'family') return `energy +${(v * 2.5).toFixed(1)}`;
      if (k === 'recruit') return `brand +${(v * 0.6).toFixed(1)} · interest +${(v * 0.35).toFixed(1)}/wk`;
      if (k === 'brand') return `brand ${this.delta(f.brand, { dp: 1 })}`;
      if (k === 'team') return `chemistry ${this.delta(f.chem, { dp: 1 })} · trust +${(f.trust).toFixed(2)}`;
      return '';
    };
    const rows = A.rows.map(([k, n, d, i]) => `<div class="rplan"><i>${i}</i><div><b>${n}</b><small>${d}</small></div><div class="rp-eff">${eff(k)}</div>
      <div class="rp-ctl"><button class="btn sm ghost" data-plan="${k}:-1" ${p[k] <= 0 ? 'disabled' : ''}>−</button><b>${p[k]}</b><button class="btn sm ghost" data-plan="${k}:1" ${used >= A.planMax ? 'disabled' : ''}>+</button></div></div>`).join('');
    const proj = [['Skill points', `${C.player.sp} → <b>${C.player.sp + f.sp}</b>`, f.sp], ['Energy', `${Math.round(L.energy)} → <b>${Math.round(en2)}</b>`, en2 - L.energy], ['Game-day stamina', `${stam(L.energy)}% → <b>${stam(en2)}%</b>`, stam(en2) - stam(L.energy)]];
    if (A.lvl !== 'nfl') proj.push(['GPA', `${L.gpa.toFixed(2)} → <b>${U.clamp(L.gpa + f.gpa, 1.5, 4).toFixed(2)}</b>`, f.gpa]);
    proj.push(['Brand', `${Math.round(L.brand)} → <b>${Math.round(U.clamp(L.brand + f.brand, 0, 100))}</b>`, f.brand]);
    if (f.chem != null) proj.push(['Chemistry', `${CAREER.chemOf(C)} → <b>${Math.round(U.clamp(CAREER.chemOf(C) + f.chem, 0, 100))}</b>`, f.chem]);
    const tPlan = (f.trust || 0) - f.filmPen; proj.push(['Coach trust (from plan)', `${Math.round(L.coachTrust)} → <b>${Math.round(U.clamp(L.coachTrust + tPlan, 0, 100))}</b>`, tPlan]);
    const warn = []; if (en2 < 35) warn.push('Energy would end the week below 35: you will start games tired and lose stamina faster.');
    if (A.lvl === 'college' && L.gpa + f.gpa < 2.0) warn.push('GPA would drop below 2.0: academically ineligible for the next game.'); if (A.lvl === 'hs' && L.gpa + f.gpa < 2.3) warn.push('GPA under 2.3 hurts eligibility and academic schools.');
    if (f.filmMsg) warn.push(f.filmMsg.replace(/<[^>]+>/g, ''));
    if (used < A.planMax) warn.push(`${A.planMax - used} hour${A.planMax - used === 1 ? '' : 's'} unplanned — they do nothing.`);
    return `<div class="ragenda"><div class="ra-plan">${this.card(`WEEKLY AGENDA · ${used}/${A.planMax} HOURS`, `<p class="dim small">Applied after this week's game (or bye). Your plan carries over until you change it.</p>${this.bar(used, A.planMax)}${rows}`)}</div>
      <div class="ra-side">${this.card('PROJECTED AFTER THIS WEEK', proj.map(([k, v, d]) => `<div class="rrow"><span>${k}</span><b>${v} ${this.delta(d, { dp: k === 'GPA' ? 2 : 0 })}</b></div>`).join('') + (f.notes || []).map((n) => `<p class="dim small">${this.esc(n)}</p>`).join('') + `<p class="dim small">Coach trust also moves with your game grade${A.lvl === 'hs' ? ' ((grade − 62) ÷ 6)' : ' ((grade − 66) ÷ 6)'}.</p>`)}
        ${warn.length ? this.card('TRADEOFFS', warn.map((w) => `<div class="rwarn">${this.esc(w)}</div>`).join(''), { cls: 'warn' }) : ''}
        ${this.card('ACTIVITIES', `<div class="ractions">${C.week && C.week.drill ? '<span class="dim">Extra reps done this week</span>' : '<button class="btn sm" data-act="drill">Extra reps (drill)</button>'}${C.week && C.week.lifted ? '<span class="dim">Weight room done this week</span>' : '<button class="btn sm ghost" data-tab="player">Weight room</button>'}${typeof BATTLE !== 'undefined' && BATTLE.pending(C) ? '<button class="btn sm gold" data-act="comp">Competition period</button>' : ''}</div>`)}</div></div>`;
  },

  // ---------------------------------------------------------------- MY PLAYER: identity, grouped attributes, upgrades, history
  attrKeys(C) { const P = C.player; return (POSITIONS[P.pos] ? POSITIONS[P.pos].key : []).concat(['STR', 'STA', 'AWR']).filter((k, i, a) => a.indexOf(k) === i && P.ratings[k] != null); },
  ATTR_GROUP: { SPD: 'ath', ACC: 'ath', AGI: 'ath', STR: 'ath', JMP: 'ath', STA: 'ath', AWR: 'men', PRC: 'men', BCV: 'men', TUP: 'men' },
  ovrIf(C, k) { const r = C.player.ratings, o = r[k]; r[k] = Math.min(99, o + 1); const v = CAREER.ovr(C); r[k] = o; return v; },
  profile(C) {
    const A = this.L(C), P = C.player, T = A.team, keys = this.attrKeys(C), ovr = CAREER.ovr(C), arch = CAREER.arch(C);
    const w = POSITIONS[P.pos] ? POSITIONS[P.pos].w || {} : {};
    const row = (k) => { const r = P.ratings[k], c = CAREER.upCost(r, k), lift = LIFT_K.includes(k), imp = w[k] ? Math.round(w[k] * 100) : 0;
      return `<div class="rattr"><span>${this.esc(ATTR_NAMES[k])}${imp ? `<small>${imp}% of OVR</small>` : ''}</span>${this.bar(r, 99)}<b>${r}</b>${lift ? `<button class="rup" disabled title="Earned in the weight room">🏋</button>` : `<button class="rup" data-upq="${k}" ${P.sp < c || r >= 99 ? 'disabled' : ''} title="Upgrade for ${c} SP">+1<small>${c} SP</small></button>`}</div>`; };
    const grp = (id, t) => { const ks = keys.filter((k) => (this.ATTR_GROUP[k] || 'pos') === id); return ks.length ? `<div class="rag"><h5>${t}</h5>${ks.map(row).join('')}</div>` : ''; };
    const model = APPEAR.player(this.ap(P), { c1: T.c1, c2: T.c2, num: P.num, w: P.weight, hin: APPEAR.hinOf(P.height), pos: P.pos, name: P.last, size: 230, full: true });
    const id = `<div class="rid" style="--tc:${T.c1};--tc2:${T.c2}"><div class="rid-model">${model}</div><div class="rid-info">
      <div class="rid-num">#${P.num}</div><h2>${this.esc(P.first)} <b>${this.esc(P.last)}</b></h2><p>${POSITIONS[P.pos] ? POSITIONS[P.pos].name : P.pos} · ${this.esc(arch.name)}</p>
      <div class="rid-grid">${this.dataRow('Overall', `<b class="big">${ovr}</b>`)}${this.dataRow('Height / weight', `${P.height} · ${P.weight} lb`)}${this.dataRow(A.lvl === 'nfl' ? 'Age / experience' : 'Class', this.esc(A.cls))}${this.dataRow('Team', this.esc(T.name))}${this.dataRow('Depth', this.esc(A.depthTxt))}${A.lvl === 'hs' ? this.dataRow('Recruit', U.stars(P.stars) + ' · #' + CAREER.rank(C) + ' ' + P.pos) : ''}${this.dataRow('Skill points', `<b class="gold">${P.sp}</b>`)}</div>
      <p class="dim small">${this.esc(arch.d)}</p><button class="btn gold sm rid-cust" data-act="custom">CUSTOMIZE PLAYER</button></div></div>`;
    const ab = CAREER.abilList(C), cost = CAREER.abilCost(C), req = CAREER.abilReq(C);
    const abil = ab.map((a) => { const own = (P.abilities || []).includes(a.name), ok = P.sp >= cost && ovr >= req;
      return `<div class="rabil ${own ? 'own' : ''}"><div><b>${this.esc(a.name)}</b><small>${this.esc(a.d)}</small></div>${own ? '<span class="rtag gold">EQUIPPED</span>' : `<div class="rab-req"><small>${ovr >= req ? '✓' : '✗'} ${req} OVR · ${P.sp >= cost ? '✓' : '✗'} ${cost} SP</small><button class="btn sm ${ok ? 'gold' : 'ghost'}" data-abilq="${this.esc(a.name)}" ${ok ? '' : 'disabled'}>Unlock</button></div>`}</div>`; }).join('');
    const tr = (C.track || []).slice(-16), dl = (C.devLog || []).slice(-8).reverse();
    const hist = `${tr.length > 1 ? `<div class="rhist"><div><small>OVR over the last ${tr.length} weeks</small>${this.spark(tr.map((t) => t.ovr), { w: 260, h: 44 })}</div><div class="rrow"><span>Since ${this.esc(tr[0].l || 'tracking began')}</span><b>${tr[0].ovr} → ${ovr} ${this.delta(ovr - tr[0].ovr)}</b></div></div>` : '<p class="dim small">Your OVR history starts after your first week.</p>'}
      ${dl.length ? `<div class="rlog">${dl.map((x) => `<div><span class="rd pos">${this.esc(x.what)}</span><span>${this.esc(x.l || '')}</span></div>`).join('')}</div>` : ''}`;
    const gear = this.gearHTML(C);
    return `<div class="rprofile"><div class="rpr-id">${id}</div>
      <div class="rpr-attrs">${this.card(`ATTRIBUTES · <span class="gold">${P.sp} SP</span>`, grp('pos', 'Position skills') + grp('ath', 'Athleticism') + grp('men', 'Mental') + `<p class="dim small">Upgrade cost rises with the rating. Strength-type ratings are earned in the weight room.</p>`)}</div>
      <div class="rpr-abil">${this.card('ABILITIES', abil + '<p class="dim small">Every ability you own is active in games. Story decisions can also teach abilities.</p>')}</div>
      <div class="rpr-dev">${this.card('DEVELOPMENT', hist)}</div>
      ${gear ? `<div class="rpr-gear">${this.card('GEAR &amp; PERKS', gear)}</div>` : ''}
      <div class="rpr-wr">${CAREER.weightRoom(C)}</div></div>`;
  },
  gearHTML(C) {
    let perks = [], boosts = [];
    if (C.level === 'nfl' && C.pro) { perks = Object.keys(C.pro.perks || {}).filter((k) => C.pro.perks[k]).map((k) => (SHOP.find((x) => x.id === k) || { name: k })); boosts = C.pro.boosts || []; }
    else if (C.level === 'college') { perks = Object.keys(C.perks || {}).filter((k) => C.perks[k]).map((k) => (typeof COL_SHOP !== 'undefined' && COL_SHOP.find((x) => x.id === k)) || { name: k }); boosts = C.boosts || []; }
    if (!perks.length && !boosts.length) return C.level === 'hs' ? '' : `<p class="dim small">Nothing yet. ${C.level === 'nfl' ? 'The shop' : 'NIL & Money'} sells permanent perks and game-day boosts.</p>`;
    return `${perks.map((p) => `<div class="rgear"><b>${this.esc(p.name)}</b><small>${this.esc(p.d || 'permanent')}</small></div>`).join('')}${boosts.map((b) => `<div class="rgear boost"><b>${this.esc(b.name)}</b><small>${b.games} game${b.games === 1 ? '' : 's'} left</small></div>`).join('')}`;
  },
  // confirmation before spending skill points (the click handlers live in CAREER.hubClick)
  confirmUp(C, k, done) {
    const P = C.player, r = P.ratings[k], c = CAREER.upCost(r, k), o0 = CAREER.ovr(C), o1 = this.ovrIf(C, k);
    UI.modal(`<div class="rconfirm"><h3>UPGRADE ${this.esc(ATTR_NAMES[k]).toUpperCase()}</h3>
      <div class="rc-cmp"><div><small>RATING</small><b>${r} → ${r + 1}</b></div><div><small>OVERALL</small><b>${o0} → ${o1}</b>${this.delta(o1 - o0)}</div><div><small>SKILL POINTS</small><b>${P.sp} → ${P.sp - c}</b></div></div>
      ${o1 === o0 ? '<p class="dim small">This rating carries little weight at your position, so OVR won\'t move yet — it still helps on the field.</p>' : ''}
      <div class="row"><button class="btn gold" data-m="ok">UPGRADE · ${c} SP</button><button class="btn ghost" data-m="close">Cancel</button></div></div>`, (m) => { if (m === 'ok') { UI.closeModal(); done(); } });
  },
  confirmAbil(C, name, done) {
    const a = CAREER.abilList(C).find((x) => x.name === name), cost = CAREER.abilCost(C); if (!a) return;
    UI.modal(`<div class="rconfirm"><h3>UNLOCK ${this.esc(a.name).toUpperCase()}</h3><p>${this.esc(a.d)}</p><div class="rc-cmp"><div><small>SKILL POINTS</small><b>${C.player.sp} → ${C.player.sp - cost}</b></div><div><small>NEXT ABILITY</small><b>${CAREER.abilReq(C) + 4} OVR</b></div></div>
      <div class="row"><button class="btn gold" data-m="ok">UNLOCK · ${cost} SP</button><button class="btn ghost" data-m="close">Cancel</button></div></div>`, (m) => { if (m === 'ok') { UI.closeModal(); done(); } });
  },
  devLog(C, what) { C.devLog = C.devLog || []; const A = C.season; C.devLog.push({ what, l: (A && A.schedule && A.schedule[A.gi] ? A.schedule[A.gi].label : '') + ' ' + (C.level === 'nfl' ? C.season.year : C.calYear || '') }); if (C.devLog.length > 40) C.devLog.shift(); },

  // ---------------------------------------------------------------- TEAM: depth chart, coach trust, position battle
  depthTrust(C) {
    const A = this.L(C), gap = A.gap, role = A.role;
    const why = A.lvl === 'hs' ? 'Strong games (grade 74+) can move you up the CBC depth chart; bad ones (under 50) can drop a starter.'
      : `Your depth-chart rating is OVR ${A.lvl === 'college' ? '+ (trust − 50) × 0.12 + (chemistry − 50) × 0.04' : '+ (trust − 50) × 0.10 + (chemistry − 50) × 0.03'} compared with the player ahead of or behind you.${gap != null ? ` Right now you are <b>${gap >= 0 ? '+' : ''}${gap}</b> ${gap >= 0 ? 'ahead' : 'behind'}.` : ''}`;
    const status = this.card('YOUR ROLE', `<div class="rrole"><b>${this.esc(A.depthTxt)}</b><span class="rtag ${role === 'starter' ? 'up' : role === 'out' ? 'hot' : ''}">${role === 'starter' ? 'STARTER' : role === 'out' ? 'NOT ACTIVE' : 'BACKUP'}</span></div>
      ${gap != null ? `<div class="rgap">${this.bar(U.clamp(gap + 10, 0, 20), 20, { mark: 10 })}<small><span>behind</span><span>even</span><span>ahead</span></small></div>` : ''}<p class="dim small">${why}</p>
      <h5>How to earn playing time</h5><ul class="rlist"><li>Game grades: the biggest lever, every week.</li><li>Film hours: skipping film costs trust (${A.lvl === 'hs' ? '−4 at 0 hrs' : A.lvl === 'college' ? '−5 at 0 hrs, −2 at 1' : '−6 at 0 hrs, −2 at 1–2'}).</li>${A.lvl !== 'hs' ? '<li>Team &amp; coaches hours: chemistry and trust.</li>' : ''}<li>Raise your OVR with skill points and the weight room.</li>${typeof BATTLE !== 'undefined' ? '<li>Position battles: the weekly competition period.</li>' : ''}</ul>`);
    return `<div class="rgrid2">${status}${this.trustCard(C, A, false)}${typeof BATTLE !== 'undefined' ? BATTLE.card(C) : ''}${typeof ROSTERS !== 'undefined' ? ROSTERS.card(C) : ''}</div>`;
  },

  // ---------------------------------------------------------------- SEASON dashboard
  season(C) {
    const A = this.L(C), s = A.s, g = A.games, done = g.filter((x) => x.res && !x.res.bye), pf = done.reduce((a, x) => a + (x.res.us || 0), 0), pa = done.reduce((a, x) => a + (x.res.them || 0), 0);
    const grades = done.map((x) => x.res.grade).filter((x) => x != null), avg = grades.length ? grades.reduce((a, b) => a + b, 0) / grades.length : null;
    const chips = [this.chip('RECORD', s.w + '-' + s.l), A.lvl === 'college' && A.team.conf !== 'IND' ? this.chip('CONF', (s.cw || 0) + '-' + (s.cl || 0)) : '', A.poll ? this.chip('AP RANK', '#' + A.poll) : A.lvl === 'college' ? this.chip('AP RANK', 'NR') : '',
      this.chip('POINTS', `${pf}–${pa}`, { sub: done.length ? this.delta(pf - pa) : '' }), this.chip('AVG GRADE', avg != null ? CAREER.letter(avg) + ' · ' + Math.round(avg) : '—'), this.chip('GAMES', `${grades.length} played`)].join('');
    const rows = g.map((x) => x.bye ? `<div class="rsg bye"><span>${this.esc(x.label)}</span><b>BYE</b><span></span><span></span></div>`
      : `<div class="rsg ${x.res ? (x.res.w ? 'w' : 'l') : ''} ${x.cur ? 'cur' : ''}"><span>${this.esc(x.label)}</span><b>${x.home ? 'vs' : '@'} ${x.opp.rk ? '#' + x.opp.rk + ' ' : ''}${this.esc(x.opp.short)}</b>
        <span>${x.res ? `<em class="${x.res.w ? 'w' : 'l'}">${x.res.w ? 'W' : 'L'}</em> ${x.res.us}-${x.res.them}` : x.tags.map(([t, k]) => this.tag(t, k)).join('')}</span>
        <span class="rsg-g">${x.res && x.res.grade != null ? `${this.bar(x.res.grade, 100)}<b>${CAREER.letter(x.res.grade)}</b>` : x.res ? '<small class="dim">DNP</small>' : ''}</span></div>`).join('');
    const line = CAREER.statLine(C.player.pos, C.stats && C.stats.season) || '—';
    return `<div class="rseason"><div class="rchips">${chips}</div>
      <div class="rgrid2">${this.card(`${A.year} ${this.esc(A.team.name).toUpperCase()}`, `<div class="rsched full">${rows}</div>`)}
      <div>${this.card('YOUR SEASON', `<p class="statline">${this.esc(line)}</p>${grades.length > 1 ? `<small class="dim">Game grades</small>${this.spark(grades, { min: 30, max: 100, w: 300, h: 46 })}` : ''}`)}
        ${s.newAwards && s.newAwards.length ? this.card('AWARDS', s.newAwards.map((a) => `<div>🏆 ${this.esc(a)}</div>`).join('')) : ''}</div></div></div>`;
  },

  // ---------------------------------------------------------------- CAREER: milestones and timeline (only stored data)
  career(C) {
    const P = C.player, pos = P.pos, items = [];
    if (C.hs && C.hs.seasons) for (const h of C.hs.seasons) items.push({ y: h.year, k: 'hs', t: `CBC Cadets · ${h.w}-${h.l}${h.champion ? ' · STATE CHAMPIONS' : ''}`, d: CAREER.statLine(pos, h.st) });
    if (C.recruit && C.recruit.committed && typeof SCHOOLS !== 'undefined') { const s = SCHOOLS.find((x) => x.abbr === C.recruit.committed); if (s) items.push({ y: C.hs ? C.hs.grad - 1 : '', k: 'mile', t: `Committed to ${s.name}` }); }
    if (C.col && C.col.history) for (const h of C.col.history) items.push({ y: h.year, k: 'col', t: `${(COLLEGE_BY[h.school] || { name: h.school }).name} · ${h.cls} · ${h.w}-${h.l}${h.note ? ' · ' + h.note : ''}`, d: CAREER.statLine(pos, h.st) });
    if (C.pro && C.pro.draft) { const d = C.pro.draft; items.push({ y: d.year, k: 'mile', t: d.udfa ? `Signed as an undrafted free agent (${NFL.tname(d.team)})` : d.round ? `NFL Draft · Round ${d.round}, Pick ${d.pick} · ${NFL.tname(d.team)}` : 'NFL Draft' }); }
    if (C.pro && C.pro.history) for (const h of C.pro.history) items.push({ y: h.year, k: 'nfl', t: `${NFL.tname(h.team)} · ${h.w}-${h.l}${h.note ? ' · ' + h.note : ''}`, d: CAREER.statLine(pos, h.st) + (h.gp != null ? ' · ' + h.gp + ' GP' : '') });
    const A = this.L(C); items.push({ y: A.year, k: 'now', t: `${A.team.name} · ${A.s.w}-${A.s.l} · in progress`, d: CAREER.statLine(pos, C.stats && C.stats.season) });
    const awards = [].concat(C.colAwards || (C.col && C.col.awards) || [], (C.pro && C.pro.awards) || []).filter((a) => !/NFL Draft:|undrafted/.test(a));
    const mile = [];
    const tot = (o) => o && Object.keys(o).length ? CAREER.statLine(pos, o) : null;
    if (C.col && tot(C.col.career)) mile.push(['College career', tot(C.col.career)]);
    if (C.pro && tot(C.pro.career)) mile.push(['NFL career', tot(C.pro.career)]);
    if (C.pro) { const p = C.pro; const hon = [p.probowls ? p.probowls + '× Pro Bowl' : '', p.allpro1 ? p.allpro1 + '× 1st-team All-Pro' : '', p.mvps ? p.mvps + '× MVP' : '', p.rings ? p.rings + '× champion' : ''].filter(Boolean).join(' · '); if (hon) mile.push(['Honors', hon]); }
    const tl = items.map((x) => `<div class="rtl ${x.k}"><i></i><div><small>${this.esc(x.y)}</small><b>${this.esc(x.t)}</b>${x.d ? `<span>${this.esc(x.d)}</span>` : ''}</div></div>`).join('');
    return `<div class="rgrid2">${this.card('CAREER TIMELINE', `<div class="rtimeline">${tl}</div>`)}<div>${mile.length ? this.card('MILESTONES', mile.map(([k, v]) => this.dataRow(k, this.esc(v))).join('')) : ''}
      ${this.card('AWARDS &amp; HONORS', awards.map((a) => `<div class="raward">🏆 ${this.esc(a)}</div>`).join('') || '<p class="dim small">None yet.</p>')}</div></div>`;
  },

  // ---------------------------------------------------------------- GAME DAY: pre-game, in-game objectives + drive ticker
  pregame(C, go) {
    const A = this.L(C), g = A.next; if (!g || g.bye || A.inProg) return go();
    C.week = C.week || {}; if (!C.week.obj || C.week.objGi !== A.s.gi) { C.week.obj = this.objectives(C); C.week.objGi = A.s.gi; }
    const ur = this.usRating(A), o = g.opp, T = A.team;
    const stakes = []; if (g.tags.some(([t]) => /PLAYOFF|POSTSEASON|FINAL|TITLE/.test(t))) stakes.push('Win or go home.'); if (g.tags.some(([t]) => t === 'RIVALRY')) stakes.push('Rivalry week: the crowd is louder and the coaches remember this one.');
    if (o.rk) stakes.push(`A win over a ranked team counts for more in the poll.`); if (ur != null && o.r != null) stakes.push(ur >= o.r ? `You're the better team on paper (${ur} vs ${o.r}).` : `You're the underdog (${ur} vs ${o.r}).`);
    const role = A.lvl === 'college' ? COLLEGE.gameCtx(C, A.s.gi).role : A.role;
    UI.modal(`<div class="rpre rpre-full" style="--tc:${T.c1};--oc:${o.c1}"><div class="kicker">${this.esc(g.label)} · ${g.home ? 'HOME' : 'AWAY'}</div>
      ${this.band({ left: Object.assign(this.teamOf(C, T.abbr, 'us'), { home: g.home }), right: Object.assign(this.teamOf(C, o.abbr, 'them'), { home: !g.home }), center: 'KICKOFF', sub: ur != null && o.r != null ? 'RTG ' + ur + ' · ' + o.r : '', small: true })}
      <div class="rtags">${g.tags.map(([t, k]) => this.tag(t, k)).join('')}</div>${stakes.map((x) => `<p class="rstake">${this.esc(x)}</p>`).join('')}
      <div class="rpre-obj"><h5>GAME OBJECTIVES <small>+1 SP each · all three: +2 coach trust</small></h5>${C.week.obj.map((x) => `<div class="robj">◇ ${this.esc(x.t)}</div>`).join('')}</div>
      <p class="dim small">${role === 'starter' ? 'You start.' : role === 'backup' ? 'You are a backup: you will see rotation snaps and garbage time.' : 'You will not play in this game.'} Energy ${Math.round(C.life.energy)} → stamina ${Math.round(U.clamp(C.life.energy / 100, 0.55, 1) * 100)}%.</p>
      <div class="row mact"><button class="btn gold big" data-m="go">KICK OFF</button><button class="btn ghost" data-m="close">Back</button></div></div>`, (m) => { if (m === 'go') { UI.closeModal();
        // v38: the first game on a touchscreen offers the touch tutorial (as this player) before kickoff
        if (typeof TOUCH !== 'undefined' && TOUCH.gameTut(C, go, () => TUTORIAL.start(C, () => this.pregame(C, go)))) return;
        go(); } });
  },
  // in-game: compact objectives (bottom-left, never over the field's centre) and a non-blocking drive ticker
  hud(MT) {
    const M = MT.M, C = MT.C; if (!M || !C || M.simGame) return;
    let el = document.getElementById('objHud'); const host = document.getElementById('match'); if (!host) return;
    if (!el) { el = document.createElement('div'); el.id = 'objHud'; ((typeof RN !== 'undefined' && RN.hudCol && RN.hudCol()) || host).appendChild(el); el.onclick = () => el.classList.toggle('min'); if (typeof TOUCH !== 'undefined' && TOUCH.active) el.classList.add('min'); }   // v38: tucked away on phones (tap to open)
    if (!M.obj || !M.obj.length) { el.classList.add('hidden'); } else {
      el.classList.remove('hidden'); const st = M.stats || {};
      el.innerHTML = `<b>OBJECTIVES</b>${M.obj.map((o) => { const v = this.objVal(C, o, st), d = this.objDone(C, o, st); return `<div class="${d ? 'done' : ''}"><i>${d ? '✓' : '◇'}</i><span>${this.esc(o.t)}</span><em>${this.objFmt(o, v)}</em></div>`; }).join('')}`;
    }
    this.driveTick(M);
  },
  // drives are read from the play-by-play box (one row per snap, tagged with the side on offence): a drive ends when
  // the offence flips. Its result comes from the scoring log or the last snap; unclear endings show no chip.
  driveTick(M) {
    let D = this._drv; if (!D || D.M !== M) D = this._drv = { M, box: (M.box || []).length, sc: (M.scoring || []).length, log: M.log.length, cur: null };
    const box = M.box || [], done = [];
    for (; D.box < box.length; D.box++) { const b = box[D.box]; if (!b || b.o == null) continue; const o = !!b.o;
      if (D.cur && D.cur.o !== o && D.cur.plays) { done.push(D.cur); D.cur = null; }
      if (!D.cur) D.cur = { o, plays: 0, yds: 0, last: null }; D.cur.plays++; D.cur.yds += b.yds || 0; D.cur.last = b; }
    if (!done.length) return;
    const X = done[done.length - 1], side = X.o ? 'us' : 'them', sc = (M.scoring || []).slice(D.sc).filter((e) => e.team === side), lines = M.log.slice(D.log).join(' | ');
    D.sc = (M.scoring || []).length; D.log = M.log.length;
    const ev = sc.length ? sc[sc.length - 1].ev : null;
    const how = X.last && X.last.int ? 'INTERCEPTION' : X.last && X.last.fum ? 'FUMBLE' : ev === 'td' || (sc.some((e) => e.ev === 'td')) ? 'TOUCHDOWN' : ev === 'fg_good' ? 'FIELD GOAL' : /punt/i.test(lines) ? 'PUNT' : /downs/i.test(lines) ? 'TURNOVER ON DOWNS' : /FG (no good|BLOCKED)/i.test(lines) ? 'MISSED FG' : '';
    if (X.plays < 3 || !how) return;
    let el = document.getElementById('driveChip'); const host = document.getElementById('match'); if (host && !el) { el = document.createElement('div'); el.id = 'driveChip'; host.appendChild(el); }
    if (!el) return;
    el.innerHTML = `<small>${this.esc(X.o ? M.usAbbr : M.oppAbbr)} DRIVE</small><b>${X.plays} plays · ${X.yds} yds</b><em class="${/TOUCH|FIELD/.test(how) ? 'up' : ''}">${how}</em>`;
    el.classList.remove('hidden'); el.classList.add('on'); clearTimeout(this._dt); this._dt = setTimeout(() => el.classList.remove('on'), 3600);
  },

  // a week with no game (bye): what the plan did, before → after
  weekSummary(C, title, before, lines, done) {
    const fresh = before.news ? (C.news || []).filter((x) => !before.news.has(x)) : (lines || []);
    UI.render(`<div class="page bpost"><div class="bp-top"><span>ROAD TO GLORY</span><i>/</i><b>${this.esc(title)}</b></div>
      <div class="bgrid pg-all"><div class="bg-b" style="grid-column:span 5"><section class="bcard"><header><h4>THIS WEEK</h4><span>change since last week</span></header>${this.progress({ before, after: this.snap(C), lvl: C.level, C })}</section></div>
      <div class="bg-e" style="grid-column:span 4"><section class="bcard"><header><h4>AROUND THE TEAM</h4></header>${this.wire(fresh)}</section></div>
      <div class="bg-f" style="grid-column:span 3"><section class="bcard"><header><h4>UP NEXT</h4></header>${this.upNext(C)}<button class="btn big gold bcont" id="cont" autofocus>CONTINUE<small>Enter</small></button></section></div></div></div>`);
    const go = document.getElementById('cont'); go.onclick = done; try { go.focus(); } catch (e) { } this.enterKey(go);
    if (UI.app().querySelector) UI.app().onclick = (e) => { const r = e.target.closest && e.target.closest('.bp-r'); if (r) r.classList.toggle('open'); };
  },

  // ======================================================================================================================
  //  v37 BROADCAST COMPONENTS — the game's "TV package": a scoreboard band, team identity, stat tiles, comparison bars,
  //  a scoring timeline, a news wire and a matchup preview. Used by the postgame, the pre-game screen, the dashboard's next
  //  game and the bye-week summary, so the whole career reads like one game.
  // ======================================================================================================================
  // a team as the band shows it: logo, names, record (only records the game tracks)
  teamOf(C, abbr, side) {
    const lvl = C.level || 'hs'; let t = null, rec = '', rk = null;
    if (lvl === 'hs') { if (abbr === 'CBC') { t = { abbr: 'CBC', name: CBC.name, mascot: 'Cadets', c1: CBC.c1, c2: CBC.c2, lg: 'hs' }; rec = C.season.w + '-' + C.season.l; } else { const k = Object.keys(HS_OPPS).find((x) => HS_OPPS[x].abbr === abbr || x === abbr); const O = k ? HS_OPPS[k] : null; if (O) t = { abbr: O.abbr, name: O.name, mascot: O.mascot, c1: O.c1, c2: O.c2, lg: 'hs', r: O.r }; } }
    else if (lvl === 'college') { const O = COLLEGE_BY[abbr]; if (O) { t = Object.assign({ lg: 'college' }, O); const R = COLLEGE.rec(C, abbr); rec = R ? R.w + '-' + R.l + (O.conf !== 'IND' && R.cw != null ? ' (' + R.cw + '-' + R.cl + ' ' + (CONF_NAMES[O.conf] || '') + ')' : '') : ''; rk = COLLEGE.rank(C, abbr); } }
    else { const O = NFL_BY[abbr]; if (O) { t = Object.assign({ lg: 'nfl' }, O, { name: O.city + ' ' + O.name, mascot: O.name }); const R = NFL.rec(C, abbr); rec = R ? R.w + '-' + R.l : ''; } }
    if (!t) t = { abbr: abbr || '?', name: abbr || '?', c1: '#3b4a6b', c2: '#ffffff', lg: lvl };
    return Object.assign({}, t, { rec, rk, side });
  },
  logo(t, sz) { try { return BRANDING.logo(t, sz || 64); } catch (e) { return `<b class="blogo" style="--tc:${t.c1}">${this.esc(t.abbr)}</b>`; } },
  // the scoreboard band: two teams, scores (or records before kickoff), a centre label. win = 'us'|'them'|null
  band(o) {
    const side = (t, sc, cls) => `<div class="bb-t ${cls} ${o.win ? (o.win === t.side ? 'won' : 'lost') : ''}" style="--tc:${t.c1};--tc2:${t.c2 || '#fff'}">
      <div class="bb-logo">${this.logo(t, o.small ? 54 : 84)}</div><div class="bb-id"><small>${t.rk ? '#' + t.rk + ' · ' : ''}${this.esc(t.home ? 'HOME' : 'AWAY')}</small><b>${this.esc(t.abbr)}</b><span>${this.esc(t.name)}${t.mascot && t.name.indexOf(t.mascot) < 0 ? ' ' + this.esc(t.mascot) : ''}</span>${t.rec ? `<em>${this.esc(t.rec)}</em>` : ''}</div>
      ${sc != null ? `<div class="bb-score">${sc}</div>` : ''}</div>`;
    return `<div class="bband ${o.small ? 'small' : ''}">${side(o.left, o.ls, 'l')}<div class="bb-mid"><b>${this.esc(o.center)}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</div>${side(o.right, o.rs, 'r')}</div>`;
  },
  // the player's numbers that matter at his position (only stats the game tracks)
  tiles(pos, st) {
    st = st || {}; const n = (k) => st[k] || 0, has = (k) => st[k] != null, pct = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '—', avg = (a, b) => b ? (a / b).toFixed(1) : '—';
    let T;
    if (pos === 'QB') { T = [['C/ATT', n('comp') + '/' + n('passAtt'), 'big'], ['PASS YDS', n('passYds'), 'big'], ['PASS TD', n('passTD')], ['INT', n('int'), n('int') ? 'neg' : ''], ['COMP %', pct(n('comp'), n('passAtt'))]]; if (n('rushAtt')) T.push(['RUSH YDS', n('rushYds')], ['RUSH TD', n('rushTD')]); if (has('sacked')) T.push(['SACKED', n('sacked'), n('sacked') ? 'neg' : '']); }
    else if (pos === 'HB') { T = [['CAR', n('rushAtt')], ['RUSH YDS', n('rushYds'), 'big'], ['YDS/CAR', avg(n('rushYds'), n('rushAtt'))], ['RUSH TD', n('rushTD'), 'big'], ['REC', n('rec')], ['REC YDS', n('recYds')]]; if (n('fumbles')) T.push(['FUM', n('fumbles'), 'neg']); }
    else if (pos === 'WR' || pos === 'TE') { T = [['REC', n('rec'), 'big'], ['REC YDS', n('recYds'), 'big'], ['YDS/REC', avg(n('recYds'), n('rec'))], ['REC TD', n('recTD')]]; if (has('targets')) T.splice(1, 0, ['TGT', n('targets')]); if (n('drops')) T.push(['DROPS', n('drops'), 'neg']); }
    else if (pos === 'K') { T = [['FG', n('fgMade') + '/' + n('fgAtt'), 'big'], ['LONG', n('fgLong') || '—'], ['XP', n('xpMade') + '/' + n('xpAtt')]]; }
    else { T = [['TACKLES', n('tackles'), 'big'], ['TFL', n('tfl')], ['SACKS', n('sacks'), n('sacks') ? 'big' : ''], ['INT', n('ints')], ['PBU', n('pd')]]; if (n('ff')) T.push(['FF', n('ff')]); if (n('fr')) T.push(['FR', n('fr')]); }
    return `<div class="btiles">${T.map(([k, v, c]) => `<div class="bst ${c || ''}"><b>${v}</b><small>${k}</small></div>`).join('')}</div>`;
  },
  // two-team comparison with horizontal bars; rows: [label, us, them, lowerIsBetter]
  near(a, b) { const h = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; }, x = h(a), y = h(b); return !x || !y || Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 90; },
  compare(us, them, rows) {
    const lum = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return 0; const v = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const tc = !this.near(us.c1, them.c1) && lum(them.c1) > 0.12 ? them.c1 : !this.near(us.c1, them.c2) && lum(them.c2) > 0.25 ? them.c2 : '#b8c4dc';   // two red teams (or a near-black colour on the dark card) still read as two teams
    return `<div class="bcmp"><div class="bc-h"><span>${this.logo(us, 30)}<b>${this.esc(us.abbr)}</b></span><span></span><span><b>${this.esc(them.abbr)}</b>${this.logo(them, 30)}</span></div>
      ${rows.map(([k, a, b, low, fa, fb]) => { const x = +a || 0, y = +b || 0, tot = Math.abs(x) + Math.abs(y), pa = tot ? Math.abs(x) / tot * 100 : 50, win = x === y ? 0 : (low ? x < y : x > y) ? 1 : -1;
        return `<div class="bc-r"><b class="${win > 0 ? 'win' : ''}">${fa != null ? fa : a}</b><div class="bc-mid"><small>${k}</small><div class="bc-bar"><i class="us" style="width:${pa.toFixed(1)}%;--tc:${us.c1}"></i><i class="them" style="width:${(100 - pa).toFixed(1)}%;--tc:${tc}"></i></div></div><b class="${win < 0 ? 'win' : ''}">${fb != null ? fb : b}</b></div>`; }).join('')}</div>`;
  },
  // how the score developed: every scoring event in order, by quarter, with the running score
  EVK: { td: ['TD', 'Touchdown', 'td'], def_td: ['TD', 'Defensive TD', 'td'], st_td: ['TD', 'Return TD', 'td'], xp_good: ['PAT', 'Extra point', 'xp'], xp_miss: ['PAT', 'PAT no good', 'miss'], two_good: ['2PT', '2-pt good', 'two'], two_fail: ['2PT', '2-pt failed', 'miss'], def_two: ['D2', 'Def. 2-pt return', 'two'], fg_good: ['FG', 'Field goal', 'fg'], safety: ['SAF', 'Safety', 'saf'] },
  timeline(M, us, them) {
    const ev = (M.scoring || []).filter((e) => this.EVK[e.ev]); if (!ev.length) return '';
    let a = 0, b = 0, q = null; const qn = (x) => x > 4 ? 'OT' : 'Q' + x, clk = (c) => c != null ? Math.floor(c / 60) + ':' + String(Math.round(c % 60)).padStart(2, '0') : '';
    return `<div class="btl">${ev.map((e) => { const [tag, lab, k] = this.EVK[e.ev], t = e.team === 'us' ? us : them; if (e.team === 'us') a += e.pts || 0; else b += e.pts || 0; const head = e.q !== q ? `<div class="btl-q">${qn(e.q)}</div>` : ''; q = e.q;
      return `${head}<div class="btl-r ${k} ${e.team}" style="--tc:${t.c1}"><span class="btl-c">${clk(e.clock)}</span><span class="btl-lg">${this.logo(t, 22)}</span><span class="btl-tag">${tag}</span><span class="btl-l"><b>${this.esc(t.abbr)}</b> ${lab}</span><span class="btl-p">${e.pts ? '+' + e.pts : '—'}</span><span class="btl-s">${a}–${b}</span></div>`; }).join('')}</div>`;
  },
  // the career news wire for this week: what the game logged (offers, visits, NIL, depth chart, press) — nothing invented
  wire(items) {
    const kind = (h) => /NIL offer|NIL deal/i.test(h) ? ['money', '💰', 'NIL OFFER'] : /scholarship|has offered you|offered you a|OFFER:/i.test(h) ? ['offer', '🎓', 'SCHOLARSHIP OFFER'] : /commit/i.test(h) ? ['offer', '✍', 'COMMITMENT'] : /visit/i.test(h) ? ['visit', '🏟', 'RECRUITING VISIT'] : /interest|recruit/i.test(h) ? ['recruit', '📈', 'RECRUITING'] : /NIL|endorse|\$|rev-share|money/i.test(h) ? ['money', '💰', 'NIL & MONEY'] : /BATTLE/i.test(h) ? ['battle', '⚔', 'POSITION BATTLE'] : /DEPTH|starter|named|depth chart/i.test(h) ? ['depth', '📋', 'DEPTH CHART'] : /injur/i.test(h) ? ['injury', '🩹', 'INJURY'] : /GPA|eligib|academ/i.test(h) ? ['acad', '📚', 'ACADEMICS'] : /coach|film|trust/i.test(h) ? ['coach', '🗣', 'COACHING STAFF'] : /ABILITY/i.test(h) ? ['dev', '⚡', 'DEVELOPMENT'] : ['news', '📰', 'PROGRAM NEWS'];
    const L = items.map((x) => typeof x === 'string' ? { h: x } : x.kind ? { h: x.head, b: x.body, rel: true } : { h: x.t || '' }).filter((x) => x.h);
    if (!L.length) return '<p class="bw-none">A quiet week around the program — no offers, visits or roster news.</p>';
    return `<div class="bwire">${L.map((x) => { const [k, i, t] = x.rel ? ['press', '📣', 'PRESS RELEASE'] : kind(x.h); return `<div class="bw ${k}"><i>${i}</i><div><small>${t}</small><p>${x.h}</p>${x.b ? `<em>${x.b}</em>` : ''}</div></div>`; }).join('')}</div>`;
  },
  // weekly progression, grouped, every value with its change and a plain-language explanation (click a row)
  HELP: { ovr: 'Your overall rating, from your attributes weighted for your position.', sp: 'Spend skill points on attributes in My Player → Profile.', tr: 'How much the coaches trust you (0–100). It moves your depth-chart rating and position battles; good game grades and film study raise it.', d: 'Where you are on the depth chart at your position.', tape: 'Your highlight tape (0–100): what college recruiters see. Each game\'s grade pulls it up or down.', prk: 'Your national rank at your position among recruits — lower is better.', aprk: 'Your team\'s AP poll rank — lower is better.', en: 'Energy (0–100) sets your stamina in the next game; recovery hours restore it.', gpa: 'Grade point average. Below 2.0 in college (2.3 in high school) puts eligibility at risk.', ch: 'Chemistry with teammates (0–100): better throws, catches and blocks for you.', br: 'Your brand (0–100): drives NIL and endorsement income.', stars: 'Recruiting stars, from your recruit score.', rec: 'Team record this season.', inj: 'Weeks you are out injured.', cash: 'Money in the bank after this week.' },
  // one progression row: value, change (▲ green / ▼ red / — unchanged), and a plain-language explanation revealed on click
  prow(key, k, v, d, f) { f = f || {}; const sign = d == null || isNaN(d) || Math.abs(d) < (f.dp ? Math.pow(10, -f.dp) / 2 : 0.5) ? 0 : (f.invert ? -d : d) > 0 ? 1 : -1;
      return `<button class="bp-r ${sign > 0 ? 'up' : sign < 0 ? 'dn' : ''}" data-help="${key}" type="button"><span class="bp-k">${k}</span><b>${v}</b><span class="bp-d">${d == null || isNaN(d) ? '' : sign === 0 ? '—' : (sign > 0 ? '▲ ' : '▼ ') + (f.raw || Math.abs(+d).toFixed(f.dp || 0))}</span><span class="bp-help">${this.esc(this.HELP[key] || '')}</span></button>`; },
  progress(o) {
    const a = o.after || {}, b = o.before || {}, X = o.extra || {}, row = this.prow.bind(this);
    const num = (k) => a[k] != null && b[k] != null ? a[k] - b[k] : null;
    const rat = []; if (b.rat && o.C) for (const k in o.C.player.ratings) { const d = o.C.player.ratings[k] - (b.rat[k] || 0); if (d) rat.push(`<span class="${d > 0 ? 'up' : 'dn'}">${this.esc(ATTR_NAMES[k] || k)} ${d > 0 ? '+' : ''}${d}</span>`); }
    const g = [['PLAYER DEVELOPMENT', [row('ovr', 'Overall', a.ovr, num('ovr')), row('sp', 'Skill points', a.sp, num('sp'))].concat(rat.length ? [`<div class="bp-rat">${rat.join('')}</div>`] : [])],
      ['COACHING & STANDING', [row('tr', 'Coach trust', a.tr, num('tr')), row('d', 'Depth chart', this.esc(a.d || '—'), a.rk != null && b.rk != null ? b.rk - a.rk : null, { raw: b.d && a.d && b.d !== a.d ? 'was ' + this.esc(b.d) : a.rk != null && b.rk != null && a.rk !== b.rk ? Math.abs(b.rk - a.rk) + ' spot' + (Math.abs(b.rk - a.rk) === 1 ? '' : 's') : '' })].concat(X.standing || [])],
      ['CONDITION', [row('en', 'Energy', a.en, num('en'))].concat(X.condition || [])],
      ['ACADEMICS & TEAM', (o.lvl !== 'nfl' ? [row('gpa', 'GPA', a.gpa != null ? (+a.gpa).toFixed(2) : '—', num('gpa'), { dp: 2 })] : []).concat([row('ch', 'Chemistry', a.ch, num('ch')), row('br', 'Brand', a.br, num('br'))]).concat(X.team || [])]];
    return `<div class="bprog">${g.map(([t, rs]) => `<div class="bp-g"><h5>${t}</h5>${rs.join('')}</div>`).join('')}<p class="bp-tip">Tap a row for what it means.</p></div>`;
  },
  // the next game, previewed: logos, records, week, why it matters
  upNext(C) {
    const A = this.L(C), g = A.next; if (!g) return `<div class="bnext none"><b>SEASON COMPLETE</b><span>${A.s.w}-${A.s.l}</span></div>`;
    if (g.bye) return `<div class="bnext none"><small>${this.esc(g.label)}</small><b>BYE WEEK</b><span>Rest, train and recover.</span></div>`;
    const us = Object.assign(this.teamOf(C, A.team.abbr, 'us'), { home: g.home }), them = Object.assign(this.teamOf(C, g.opp.abbr, 'them'), { home: !g.home }), ur = this.usRating(A);
    return `<div class="bnext"><small>${this.esc(g.label)} · ${g.home ? 'HOME' : 'AWAY'}</small><div class="bn-mu"><div>${this.logo(us, 64)}<b>${this.esc(us.abbr)}</b><em>${this.esc(us.rec || '')}</em></div><span>${g.home ? 'VS' : '@'}</span><div>${this.logo(them, 64)}<b>${them.rk ? '#' + them.rk + ' ' : ''}${this.esc(them.abbr)}</b><em>${this.esc(them.rec || them.name)}</em></div></div>
      <div class="rtags">${g.tags.map(([t, k]) => this.tag(t, k)).join('')}</div>${ur != null && g.opp.r != null ? `<p>Team rating ${ur} vs ${g.opp.r} · ${ur >= g.opp.r ? 'favored' : 'underdog'}</p>` : ''}</div>`;
  },
  // ---------------------------------------------------------------- POSTGAME (all levels)
  // o: { lvl, C, game, kicker, us:{abbr,score}, them:{abbr,score}, win, ot, M, line, grade, gradeSub, obj, before, after, extra, note, awards, autos }
  post(o) {
    const C = o.C || CAREER.C, M = o.M || {}, b = o.before || {}, A = this.L(C), P = C.player, gm = o.game || {};
    const us = Object.assign(this.teamOf(C, A.team.abbr, 'us'), { home: !!gm.home }), them = Object.assign(this.teamOf(C, o.them.abbr, 'them'), { home: !gm.home });
    if (us.abbr === '?' || !us.name) Object.assign(us, { abbr: o.us.abbr }); if (them.name === them.abbr && M.oppName) them.name = M.oppName;
    const win = o.us.score > o.them.score ? 'us' : o.us.score < o.them.score ? 'them' : null, wk = this.esc(o.kicker || '');
    const band = this.band({ left: us, right: them, ls: o.us.score, rs: o.them.score, center: o.ot ? 'FINAL / OT' : 'FINAL', sub: win === 'us' ? '<span class="bres w">WIN</span>' : win === 'them' ? '<span class="bres l">LOSS</span>' : '<span class="bres">TIE</span>', win });
    // YOUR GAME
    const ob = o.obj, grade = o.grade, gl = grade != null ? CAREER.letter(grade) : null, perf = grade == null ? '' : grade >= 85 ? 'DOMINANT' : grade >= 75 ? 'STRONG' : grade >= 65 ? 'SOLID' : grade >= 55 ? 'UNEVEN' : 'ROUGH DAY';
    const model = APPEAR.player(this.ap(P), { c1: us.c1, c2: us.c2, num: P.num, w: P.weight, hin: APPEAR.hinOf(P.height), pos: P.pos, name: P.last, size: 170, full: true });
    const played = grade != null;
    const yourGame = `<section class="bcard bgame" style="--tc:${us.c1}"><header><h4>YOUR GAME</h4><span>${this.esc(P.first)} ${this.esc(P.last)} · #${P.num} · ${P.pos}</span></header>
      <div class="bg-body"><div class="bg-model">${model}</div><div class="bg-main">
        ${played ? `<div class="bg-grade"><b class="g-${gl[0]}">${gl}</b><div><small>GAME GRADE ${grade}</small><span class="bg-perf">${perf}</span><em>${this.esc(o.gradeSub || '')}</em></div></div>${this.tiles(P.pos, M.stats)}` : `<div class="bg-dnp">${this.esc(o.line)}</div>`}
        ${C.stats && C.stats.season && CAREER.statLine(P.pos, C.stats.season) ? `<div class="bg-season"><small>SEASON SO FAR · ${A.s.w}-${A.s.l}</small>${this.esc(CAREER.statLine(P.pos, C.stats.season))}</div>` : ''}
        <div class="bg-foot">${ob ? `<div class="bg-obj">${ob.res.map((r) => `<span class="${r.done ? 'done' : ''}" title="${this.esc(r.t)}">${r.done ? '✓' : '✗'} ${this.esc(r.t)} <em>${this.objFmt(r, r.v)}</em></span>`).join('')}</div>` : ''}
          <div class="bg-sum">${ob ? `<span><b>${ob.met}/${ob.res.length}</b> OBJECTIVES</span>` : ''}<span><b>${(o.after && b.sp != null) ? (o.after.sp - b.sp >= 0 ? '+' : '') + (o.after.sp - b.sp) : '—'}</b> SKILL POINTS</span>${ob && !ob.live ? '<span class="dim">simulated: objectives unrewarded</span>' : ''}</div></div>
      </div></div></section>`;
    // TEAM STATS (every play run on the field)
    const box = (M.box || []).filter((x) => x && x.o != null); let team = '';
    if (box.length >= 12) {
      const side = (u) => { const L = box.filter((x) => !!x.o === u), pass = L.filter((x) => x.pass && !x.sack), rush = L.filter((x) => !x.pass); return { n: L.length, yds: L.reduce((t, x) => t + (x.yds || 0), 0), py: pass.reduce((t, x) => t + (x.yds || 0), 0), ry: rush.reduce((t, x) => t + (x.yds || 0), 0), att: pass.length, comp: L.filter((x) => x.comp).length, sk: L.filter((x) => x.sack).length, to: L.filter((x) => x.int || x.fum).length, fd: L.some((x) => 'fd' in x) ? L.filter((x) => x.fd).length : null }; };
      const U1 = side(true), T1 = side(false), rows = [];
      if (U1.fd != null) rows.push(['FIRST DOWNS', U1.fd, T1.fd]);
      rows.push(['TOTAL PLAYS', U1.n, T1.n], ['TOTAL YARDS', U1.yds, T1.yds], ['YARDS / PLAY', U1.n ? U1.yds / U1.n : 0, T1.n ? T1.yds / T1.n : 0, false, U1.n ? (U1.yds / U1.n).toFixed(1) : '—', T1.n ? (T1.yds / T1.n).toFixed(1) : '—'], ['PASSING YARDS', U1.py, T1.py], ['RUSHING YARDS', U1.ry, T1.ry], ['COMP / ATT', U1.att ? U1.comp / U1.att : 0, T1.att ? T1.comp / T1.att : 0, false, U1.comp + '/' + U1.att, T1.comp + '/' + T1.att], ['SACKS TAKEN', U1.sk, T1.sk, true], ['TURNOVERS', U1.to, T1.to, true]);
      team = `<section class="bcard"><header><h4>TEAM STATS</h4><span>${box.length} plays on the field${M.liveSnaps ? ' · ' + M.liveSnaps + ' yours live' : ''}</span></header>${this.compare(us, them, rows)}</section>`;
    }
    const tl = this.timeline(M, us, them);
    const fresh = b.news ? (C.news || []).filter((x) => !b.news.has(x)) : (o.lines || []);
    const html = `<div class="page bpost" tabindex="-1">
      <div class="bp-top"><span>ROAD TO GLORY</span><i>/</i><b>${wk} · ${o.ot ? 'FINAL / OT' : 'FINAL'}</b></div>
      ${band}${o.note ? `<div class="bnote">${this.esc(o.note)}</div>` : ''}
      <nav class="bp-tabs" role="tablist" aria-label="Postgame sections">${[['a', 'MY GAME'], ['b', 'THIS WEEK'], ['c', 'SCORING'], ['d', 'TEAM STATS'], ['e', 'NEWS']].filter(([k]) => k !== 'd' || team).map(([k, t], i) => `<button data-pg="${k}" class="${i ? '' : 'on'}" role="tab">${t}</button>`).join('')}</nav>
      <div class="bgrid pg-a">
        <div class="bg-a">${yourGame}</div>
        <div class="bg-b"><section class="bcard"><header><h4>THIS WEEK</h4><span>change since last week</span></header>${this.progress({ before: b, after: o.after, extra: o.extra, lvl: o.lvl, C })}</section></div>
        <div class="bg-c"><section class="bcard"><header><h4>SCORING SUMMARY</h4><span>${this.esc(us.abbr)} ${o.us.score} – ${o.them.score} ${this.esc(them.abbr)}</span></header>${tl || '<p class="bw-none">No scoring events were recorded for this game.</p>'}</section></div>
        <div class="bg-d">${team}</div>
        <div class="bg-e"><section class="bcard"><header><h4>AROUND THE PROGRAM</h4><span>this week</span></header>${this.wire(fresh)}${o.awards && o.awards.length ? `<div class="bwire">${o.awards.map((x) => `<div class="bw offer"><i>🏆</i><div><small>AWARD</small><p>${this.esc(x)}</p></div></div>`).join('')}</div>` : ''}</section></div>
        <div class="bg-f"><section class="bcard"><header><h4>UP NEXT</h4></header>${this.upNext(C)}<div class="bc-next">${this.nextLine(C)}</div><button class="btn big gold bcont" id="cont" autofocus>CONTINUE<small>Enter</small></button></section></div>
      </div>${o.autos || ''}</div>`;
    UI.render(html);
    const root = UI.app(); if (root && root.querySelector) {
      root.onclick = (e) => {
        const r = e.target.closest && e.target.closest('.bp-r'); if (r) r.classList.toggle('open');
        const t = e.target.closest && e.target.closest('[data-pg]'); if (t) {   // v38: phones show one section at a time
          const g = root.querySelector('.bgrid'); g.className = 'bgrid pg-' + t.dataset.pg;
          for (const x of root.querySelectorAll('.bp-tabs button')) x.classList.toggle('on', x === t);
          const top = root.querySelector('.bp-tabs'); if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' });
        }
      };
      const go = document.getElementById('cont'); try { go.focus({ preventScroll: true }); } catch (e) { }
      this.enterKey(go);
    }
  },
  // one line for the phone's sticky CONTINUE bar
  nextLine(C) {
    const A = this.L(C), g = A.next; if (!g) return 'Season complete';
    if (g.bye) return this.esc(g.label) + ' · bye week';
    return `Next: ${this.esc(g.label)} · ${g.home ? 'vs' : '@'} ${this.esc(g.opp.abbr || '')}`;
  },
  // Enter presses CONTINUE while that button is on screen and no modal is open (one listener at a time)
  enterKey(go) {
    if (typeof document.addEventListener !== 'function' || !go) return;
    if (this._postKey) document.removeEventListener('keydown', this._postKey);
    const key = (e) => { if (document.getElementById('cont') !== go) { document.removeEventListener('keydown', key); return; } if (e.key === 'Enter' && !document.querySelector('#modal:not(.hidden)')) { e.preventDefault(); document.removeEventListener('keydown', key); go.click(); } };
    document.addEventListener('keydown', key); this._postKey = key;
  },
};
// v45: settings category chips scroll to their section (no hash navigation)
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-scat]'); if (!a) return; e.preventDefault(); e.stopPropagation(); const s = document.getElementById('set-' + a.dataset.scat); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, true);
